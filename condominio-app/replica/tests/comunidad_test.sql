-- Pruebas de avisos y reservas. Base nueva: cat auth_stub.sql ../schema.sql | psql -d condo_com
-- Cada prueba imprime "OK" o "FALLA". Datos ficticios. Las fechas son relativas a hoy.
\set QUIET 1
\pset format unaligned
\pset tuples_only on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-0000000000ad'),('00000000-0000-0000-0000-00000000000c'),('00000000-0000-0000-0000-00000000000f');
insert into perfiles(id,nombre,rol) values
 ('00000000-0000-0000-0000-00000000000a','Residente A','residente'),
 ('00000000-0000-0000-0000-00000000000b','Residente B','residente'),
 ('00000000-0000-0000-0000-00000000000f','Familiar de B','residente'),
 ('00000000-0000-0000-0000-0000000000ad','Admin','admin'),
 ('00000000-0000-0000-0000-00000000000c','Guardia','guardia');
insert into unidades(id,numero) values ('10000000-0000-0000-0000-000000000001','7'),('10000000-0000-0000-0000-000000000003','23'),('10000000-0000-0000-0000-000000000004','40');
insert into membresias(unidad_id,perfil_id,tipo) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','titular'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000b','titular'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000f','familiar');
insert into areas_comunes(id,nombre,hora_abre,hora_cierra,max_horas,anticipacion_dias) values
 ('20000000-0000-0000-0000-000000000001','Salón','10:00','22:00',5,30),
 ('20000000-0000-0000-0000-000000000002','Asador','10:00','20:00',4,30);
update areas_comunes set requiere_aprobacion = true where nombre = 'Asador';
insert into areas_comunes(id,nombre,bloquear_morosos) values ('20000000-0000-0000-0000-000000000003','Alberca',true);
insert into cargos(unidad_id,tipo,concepto,periodo,monto_centavos,vence_el) values ('10000000-0000-0000-0000-000000000001','ordinaria','Cuota','2026-01-01',150000,(now() at time zone 'America/Mexico_City')::date - 5);

-- hora local de dentro de N días
create function pg_temp.h(dias int, hora text) returns timestamptz language sql as
  $$ select ((now() at time zone 'America/Mexico_City')::date + dias + hora::time) at time zone 'America/Mexico_City' $$;
create function pg_temp.esperar(nombre text, obtenido anyelement, esperado anyelement) returns text
language sql as $$ select case when obtenido is not distinct from esperado then 'OK ' || nombre
  else 'FALLA ' || nombre || ': obtuve ' || coalesce(obtenido::text,'null') || ', esperaba ' || coalesce(esperado::text,'null') end $$;
create function pg_temp.reservar(quien text, unidad text, area text, ini timestamptz, fin timestamptz) returns text
language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', quien, false);
  insert into reservas(area_id,unidad_id,reservada_por,inicio,fin) values (area::uuid, unidad::uuid, quien::uuid, ini, fin);
  return 'ok';
exception when others then return sqlerrm; end $$;

set role authenticated;
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set U7 '10000000-0000-0000-0000-000000000001'
\set U23 '10000000-0000-0000-0000-000000000003'
\set SALON '20000000-0000-0000-0000-000000000001'
\set ASADOR '20000000-0000-0000-0000-000000000002'
\set ALBERCA '20000000-0000-0000-0000-000000000003'

-- R1 reserva válida queda confirmada
select pg_temp.esperar('R1 reserva válida', pg_temp.reservar(:'B', :'U23', :'SALON', pg_temp.h(3,'16:00'), pg_temp.h(3,'20:00')), 'ok');
select pg_temp.esperar('R1b confirmada', (select estado from reservas where unidad_id = :'U23'), 'confirmada');
-- R2 reglas
select pg_temp.esperar('R2 traslape', pg_temp.reservar(:'A', :'U7', :'SALON', pg_temp.h(3,'19:00'), pg_temp.h(3,'21:00')) like '%conflicting key%', true);
select pg_temp.esperar('R2b fuera de horario', pg_temp.reservar(:'A', :'U7', :'SALON', pg_temp.h(4,'20:00'), pg_temp.h(4,'23:00')), 'el horario permitido es de 10:00 a 22:00');
select pg_temp.esperar('R2c más de 5 horas', pg_temp.reservar(:'A', :'U7', :'SALON', pg_temp.h(4,'10:00'), pg_temp.h(4,'16:00')), 'máximo 5 horas por reserva');
select pg_temp.esperar('R2d en el pasado', pg_temp.reservar(:'A', :'U7', :'SALON', pg_temp.h(-1,'10:00'), pg_temp.h(-1,'12:00')), 'elige una hora que no haya pasado');
select pg_temp.esperar('R2e demasiada anticipación', pg_temp.reservar(:'A', :'U7', :'SALON', pg_temp.h(40,'10:00'), pg_temp.h(40,'12:00')), 'solo se puede reservar con 30 días de anticipación como máximo');
select pg_temp.esperar('R2f para otra casa', pg_temp.reservar(:'A', :'U23', :'SALON', pg_temp.h(5,'10:00'), pg_temp.h(5,'12:00')) like '%row-level security%', true);
select pg_temp.esperar('R2g cruza la medianoche', pg_temp.reservar(:'A', :'U7', :'SALON', pg_temp.h(6,'21:00'), pg_temp.h(7,'01:00')) like 'el horario permitido%', true);
-- R3 no se autoconfirma en un área con aprobación
set request.jwt.claim.sub = :'A';
insert into reservas(area_id,unidad_id,reservada_por,inicio,fin,estado) values (:'ASADOR', :'U7', :'A', pg_temp.h(2,'12:00'), pg_temp.h(2,'15:00'), 'confirmada');
select pg_temp.esperar('R3 área con aprobación queda pendiente aunque pida confirmada', (select estado from reservas where area_id = :'ASADOR'), 'pendiente');
-- R4 morosos
select pg_temp.esperar('R4 moroso no reserva la alberca', pg_temp.reservar(:'A', :'U7', :'ALBERCA', pg_temp.h(2,'12:00'), pg_temp.h(2,'14:00')), 'la casa tiene pagos vencidos; ponte al corriente para reservar');
select pg_temp.esperar('R4b al corriente sí', pg_temp.reservar(:'B', :'U23', :'ALBERCA', pg_temp.h(2,'12:00'), pg_temp.h(2,'14:00')), 'ok');
-- R5 cancelar: solo la propia casa, y libera el horario
set request.jwt.claim.sub = :'A';
update reservas set estado = 'cancelada' where unidad_id = :'U23';
select pg_temp.esperar('R5 A no cancela la de B', (select count(*) from reservas where unidad_id = :'U23' and estado = 'confirmada'), 2::bigint);
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000f';
update reservas set estado = 'cancelada' where unidad_id = :'U23' and area_id = :'SALON';
select pg_temp.esperar('R5b un familiar de la casa sí cancela', (select estado from reservas where area_id = :'SALON'), 'cancelada');
select pg_temp.esperar('R5c el horario queda libre', pg_temp.reservar(:'A', :'U7', :'SALON', pg_temp.h(3,'19:00'), pg_temp.h(3,'21:00')), 'ok');
-- R6 la caseta ve las reservas pero no reserva
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select pg_temp.esperar('R6 caseta ve reservas activas', (select count(*) from reservas where estado in ('confirmada','pendiente')), 3::bigint);
select pg_temp.esperar('R6b caseta no reserva', pg_temp.reservar('00000000-0000-0000-0000-00000000000c', :'U7', :'SALON', pg_temp.h(8,'10:00'), pg_temp.h(8,'12:00')) like '%row-level security%', true);
-- R7 staff salta las reglas y aprueba
select pg_temp.esperar('R7 admin reserva fuera de horario (mantenimiento)', pg_temp.reservar(:'A'::text, :'U7', :'SALON', pg_temp.h(1,'06:00'), pg_temp.h(1,'09:00')) like 'el horario%', true);
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
insert into reservas(area_id,unidad_id,reservada_por,inicio,fin,nota) values (:'SALON', :'U7', '00000000-0000-0000-0000-0000000000ad', pg_temp.h(1,'06:00'), pg_temp.h(1,'09:00'), 'Fumigación');
select pg_temp.esperar('R7b admin sí', (select count(*) from reservas where nota = 'Fumigación'), 1::bigint);
update reservas set estado = 'confirmada' where area_id = :'ASADOR';
select pg_temp.esperar('R7c admin aprueba el asador', (select estado from reservas where area_id = :'ASADOR'), 'confirmada');
-- R8 residente no crea áreas
set request.jwt.claim.sub = :'A';
do $$ begin insert into areas_comunes(nombre) values ('Mía'); raise notice 'FALLA R8'; exception when others then raise notice 'OK R8 residente no crea áreas'; end $$;

-- V1 avisos: solo staff publica; todos leen; lectura por casa
do $$ begin insert into avisos(titulo,cuerpo) values ('x','y'); raise notice 'FALLA V1'; exception when others then raise notice 'OK V1 residente no publica avisos'; end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
insert into avisos(id,titulo,cuerpo,importante,publicado_por) values ('30000000-0000-0000-0000-000000000001','Corte de agua','Mañana de 9 a 13 h',true,auth.uid());
select pg_temp.esperar('V2 nadie ha leído: 2 casas con residentes (la 40 está vacía)', (select count(*) from casas_sin_leer('30000000-0000-0000-0000-000000000001')), 2::bigint);
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000f';
insert into lecturas_aviso(aviso_id,perfil_id) values ('30000000-0000-0000-0000-000000000001',auth.uid());
do $$ begin insert into lecturas_aviso(aviso_id,perfil_id) values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a'); raise notice 'FALLA V3'; exception when others then raise notice 'OK V3 no marca leído por otro'; end $$;
select pg_temp.esperar('V3b el familiar no ve lecturas de otros', (select count(*) from lecturas_aviso), 1::bigint);
do $$ begin perform casas_sin_leer('30000000-0000-0000-0000-000000000001'); raise notice 'FALLA V4'; exception when others then raise notice 'OK V4 residente no ve quién no ha leído'; end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
select pg_temp.esperar('V5 la lectura del familiar cuenta para la casa 23', (select string_agg(numero, ',') from casas_sin_leer('30000000-0000-0000-0000-000000000001')), '7');
