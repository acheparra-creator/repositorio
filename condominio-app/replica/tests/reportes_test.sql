-- Pruebas de reportes (tickets) y familia de cada casa. Cada línea dice OK o FALLA. Datos ficticios.
\set QUIET 1
\pset format unaligned
\pset tuples_only on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-0000000000ad'),('00000000-0000-0000-0000-00000000000c'),('00000000-0000-0000-0000-0000000000f1'),('00000000-0000-0000-0000-0000000000f2'),('00000000-0000-0000-0000-0000000000f3');
insert into perfiles(id,nombre,rol) values
 ('00000000-0000-0000-0000-00000000000a','Titular A','residente'),
 ('00000000-0000-0000-0000-00000000000b','Titular B','residente'),
 ('00000000-0000-0000-0000-0000000000ad','Admin','admin'),
 ('00000000-0000-0000-0000-00000000000c','Guardia','guardia');
insert into unidades(id,numero) values ('10000000-0000-0000-0000-000000000001','7'),('10000000-0000-0000-0000-000000000003','23');
insert into membresias(unidad_id,perfil_id,tipo) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','titular'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000b','titular');

create function pg_temp.esperar(nombre text, obtenido anyelement, esperado anyelement) returns text
language sql as $$ select case when obtenido is not distinct from esperado then 'OK ' || nombre
  else 'FALLA ' || nombre || ': obtuve ' || coalesce(obtenido::text,'null') || ', esperaba ' || coalesce(esperado::text,'null') end $$;
create function pg_temp.intentar(sql text) returns text language plpgsql as
  $$ begin execute sql; return 'ok'; exception when others then return sqlerrm; end $$;

set role authenticated;
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set U7 '10000000-0000-0000-0000-000000000001'
\set U23 '10000000-0000-0000-0000-000000000003'

-- F: familia
set request.jwt.claim.sub = :'A';
select pg_temp.esperar('F1 titular da de alta a su esposa', pg_temp.intentar($$select alta_familiar('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f1','Esposa de A','33 0000 0000','familiar')$$), 'ok');
select pg_temp.esperar('F1b y a su encargado', pg_temp.intentar($$select alta_familiar('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f2','Encargado de A',null,'encargado')$$), 'ok');
select pg_temp.esperar('F2 no puede dar de alta a otro titular', pg_temp.intentar($$select alta_familiar('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f3','X',null,'titular')$$), 'tipo inválido');
select pg_temp.esperar('F3 no puede dar de alta en otra casa', pg_temp.intentar($$select alta_familiar('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000f3','Intruso',null,'familiar')$$), 'solo el titular de la casa da de alta a su familia');
select pg_temp.esperar('F4 el titular ve los nombres de su casa', (select string_agg(nombre, ',' order by nombre) from perfiles), 'Encargado de A,Esposa de A,Titular A');
-- el titular quita al encargado el permiso de crear pases
update membresias set puede_generar_pases = false where perfil_id = '00000000-0000-0000-0000-0000000000f2';
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f2';
select pg_temp.esperar('F5 encargado sin permiso no crea pases', pg_temp.intentar($$select crear_pase('10000000-0000-0000-0000-000000000001','unico','Visita',null,now(),now()+interval '1 hour')$$), 'sin permiso para crear pases de esta unidad');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.esperar('F5b el familiar ve quién vive en su casa', (select count(*) from membresias where activa), 3::bigint);
select pg_temp.esperar('F6 un familiar no da de alta a nadie', pg_temp.intentar($$select alta_familiar('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f3','X',null,'familiar')$$), 'solo el titular de la casa da de alta a su familia');
select pg_temp.esperar('F6b un familiar no se hace titular', pg_temp.intentar($$update membresias set tipo='titular' where perfil_id='00000000-0000-0000-0000-0000000000f1'$$) <> 'ok' or (select tipo from membresias where perfil_id='00000000-0000-0000-0000-0000000000f1') = 'familiar', true);
set request.jwt.claim.sub = :'B';
select pg_temp.esperar('F7 otra casa no ve a la familia de A', (select count(*) from perfiles where nombre like '%de A'), 0::bigint);
set request.jwt.claim.sub = :'A';
select pg_temp.esperar('F8 baja del encargado', pg_temp.intentar($$select baja_familiar((select id from membresias where perfil_id='00000000-0000-0000-0000-0000000000f2'))$$), 'ok');
reset role;
select pg_temp.esperar('F8b su cuenta queda inactiva', (select activo from perfiles where id='00000000-0000-0000-0000-0000000000f2'), false);
set role authenticated;
set request.jwt.claim.sub = :'A';
select pg_temp.esperar('F9 el titular no se da de baja a sí mismo', pg_temp.intentar($$select baja_familiar((select id from membresias where perfil_id='00000000-0000-0000-0000-00000000000a'))$$), 'el titular solo lo cambia la administración');

-- T: reportes
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
insert into tickets(id,unidad_id,abierto_por,categoria,descripcion,lugar) values ('40000000-0000-0000-0000-000000000001',:'U7',auth.uid(),'mantenimiento','Fuga en la banqueta','Frente a la casa 7');
insert into ticket_fotos(ticket_id,subida_por,datos,tipo) values ('40000000-0000-0000-0000-000000000001',auth.uid(),'\xffd8ff'::bytea,'image/jpeg');
set request.jwt.claim.sub = :'A';
select pg_temp.esperar('T1 el titular ve el reporte de su esposa', (select count(*) from tickets), 1::bigint);
select pg_temp.esperar('T1b y su foto', (select count(*) from ticket_fotos), 1::bigint);
set request.jwt.claim.sub = :'B';
select pg_temp.esperar('T2 otra casa no ve el reporte', (select count(*) from tickets), 0::bigint);
select pg_temp.esperar('T2b ni la foto', (select count(*) from ticket_fotos), 0::bigint);
select pg_temp.esperar('T2c ni puede comentar', pg_temp.intentar($$insert into ticket_mensajes(ticket_id,autor_id,texto) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','hola')$$) like '%row-level security%', true);
select pg_temp.esperar('T2d ni subir fotos', pg_temp.intentar($$insert into ticket_fotos(ticket_id,subida_por,datos,tipo) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','\xffd8ff'::bytea,'image/jpeg')$$) like '%row-level security%', true);
set request.jwt.claim.sub = :'A';
update tickets set estado = 'cerrado';
select pg_temp.esperar('T3 el residente no cierra ni cambia el estado', (select estado from tickets), 'abierto');
select pg_temp.esperar('T4 foto de más de 512 KB rechazada', pg_temp.intentar($$insert into ticket_fotos(ticket_id,subida_por,datos,tipo) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',decode(repeat('00',524289),'hex'),'image/jpeg')$$) like '%check%', true);
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
insert into ticket_mensajes(ticket_id,autor_id,texto) values ('40000000-0000-0000-0000-000000000001',auth.uid(),'Mañana va el plomero');
update tickets set estado = 'en_proceso';
set request.jwt.claim.sub = :'A';
select pg_temp.esperar('T5 el residente ve la respuesta marcada como de la administración', (select autor_rol from ticket_mensajes), 'admin');
select pg_temp.esperar('T5b y el estado en proceso', (select estado from tickets), 'en_proceso');
select pg_temp.esperar('T5c sin ver el perfil del admin', (select count(*) from perfiles where rol='admin'), 0::bigint);
select pg_temp.esperar('T6 no puede marcar su mensaje como de admin', pg_temp.intentar($$insert into ticket_mensajes(ticket_id,autor_id,texto,autor_rol) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','gracias','admin')$$), 'ok');
select pg_temp.esperar('T6b el rol lo pone la base', (select autor_rol from ticket_mensajes where texto='gracias'), 'residente');
-- límite de 6 fotos por reporte
do $$ begin for i in 1..5 loop insert into ticket_fotos(ticket_id,subida_por,datos,tipo) values ('40000000-0000-0000-0000-000000000001',auth.uid(),'\xffd8ff'::bytea,'image/jpeg'); end loop; end $$;
select pg_temp.esperar('T7 la séptima foto se rechaza', pg_temp.intentar($$insert into ticket_fotos(ticket_id,subida_por,datos,tipo) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','\xffd8ff'::bytea,'image/jpeg')$$), 'el reporte ya tiene 6 fotos');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select pg_temp.esperar('T8 la caseta no ve reportes', (select count(*) from tickets), 0::bigint);
