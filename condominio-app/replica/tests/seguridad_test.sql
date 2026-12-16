\set QUIET 1
\pset format unaligned
\pset tuples_only on
-- datos ficticios (como superusuario)
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c'),('00000000-0000-0000-0000-0000000000ad');
insert into perfiles(id,nombre,rol) values ('00000000-0000-0000-0000-00000000000a','Residente A','residente'),('00000000-0000-0000-0000-00000000000b','Residente B','residente'),('00000000-0000-0000-0000-00000000000c','Guardia','guardia'),('00000000-0000-0000-0000-0000000000ad','Admin','admin');
insert into unidades(id,numero) values ('10000000-0000-0000-0000-000000000001','7'),('10000000-0000-0000-0000-000000000002','8'),('10000000-0000-0000-0000-000000000003','23');
insert into membresias(unidad_id,perfil_id,tipo) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','titular'),('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','titular'),('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000b','titular');
insert into cargos(unidad_id,tipo,concepto,periodo,monto_centavos,vence_el) values ('10000000-0000-0000-0000-000000000003','ordinaria','Cuota dic','2026-12-01',150000,'2026-12-10'),('10000000-0000-0000-0000-000000000001','ordinaria','Cuota dic','2026-12-01',150000,'2026-12-10');
insert into areas_comunes(id,nombre) values ('20000000-0000-0000-0000-000000000001','Salón');

set role authenticated;
-- 1) residente A solo ve sus cargos
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select '1 cargos visibles para A (esperado 1): ' || count(*) from cargos;
-- 2) A ve unidades 7 y 8 en saldos con datos, pero no el saldo de la 23
select '2 saldo de la 23 visto por A (esperado 0, sin cargos visibles): ' || saldo_centavos from saldos_unidad where numero='23';
-- 3) A no puede subir pago a nombre de la 23
do $$ begin insert into pagos(unidad_id,monto_centavos,pagado_el,metodo,subido_por) values ('10000000-0000-0000-0000-000000000003',100,'2026-12-01','transferencia',auth.uid()); raise notice 'FALLA: pagó por otra unidad'; exception when others then raise notice '3 OK pago ajeno bloqueado: %', sqlerrm; end $$;
-- 4) A no puede ascenderse a admin
do $$ begin update perfiles set rol='admin' where id=auth.uid(); if (select rol from perfiles where id=auth.uid())='admin' then raise notice 'FALLA: se hizo admin'; end if; exception when others then raise notice '4 OK autoascenso bloqueado: %', sqlerrm; end $$;
-- 5) A crea pase único y pase recurrente
select set_config('t.tok1', crear_pase('10000000-0000-0000-0000-000000000001','unico','Visita Juan','visita', now()-interval '1 hour', now()+interval '3 hours'), false) is not null as t1 \gset
select set_config('t.tok2', crear_pase('10000000-0000-0000-0000-000000000001','recurrente','Jardinero','jardinería', now()-interval '1 day', now()+interval '90 days', array[((extract(isodow from now() at time zone 'America/Mexico_City')::int) % 7) + 1], '08:00','15:00','\\xffd8ff'::bytea, null, 'image/jpeg'), false) is not null as t2 \gset
-- 6) A no puede crear pase para la 23
do $$ begin perform crear_pase('10000000-0000-0000-0000-000000000003','unico','X',null,now(),now()+interval '1 hour'); raise notice 'FALLA'; exception when others then raise notice '6 OK pase ajeno bloqueado: %', sqlerrm; end $$;
-- 7) pase único de 3 días rechazado
do $$ begin perform crear_pase('10000000-0000-0000-0000-000000000001','unico','X',null,now(),now()+interval '3 days'); raise notice 'FALLA'; exception when others then raise notice '7 OK: %', sqlerrm; end $$;
-- 8) residente no puede validar pases
do $$ begin perform validar_pase(current_setting('t.tok1')); raise notice 'FALLA'; exception when others then raise notice '8 OK residente no valida: %', sqlerrm; end $$;
-- 9) guardia valida
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select '9a primer uso: ' || permitido || ' / ' || motivo || ' / unidad ' || unidad from validar_pase(current_setting('t.tok1'));
select '9b segundo uso: ' || permitido || ' / ' || motivo from validar_pase(current_setting('t.tok1'));
select '9c recurrente otro día: ' || permitido || ' / ' || motivo from validar_pase(current_setting('t.tok2'));
select '9d QR falso: ' || permitido || ' / ' || motivo from validar_pase('inventado');
select '9e bitácora: ' || string_agg(resultado || ':' || coalesce(motivo_rechazo,'-'), ', ' order by ocurrio_el) from accesos;
-- 10) reservas traslapadas
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into reservas(area_id,unidad_id,reservada_por,inicio,fin) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',auth.uid(),((now() at time zone 'America/Mexico_City')::date + 3 + time '18:00') at time zone 'America/Mexico_City',((now() at time zone 'America/Mexico_City')::date + 3 + time '22:00') at time zone 'America/Mexico_City');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin insert into reservas(area_id,unidad_id,reservada_por,inicio,fin) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003',auth.uid(),((now() at time zone 'America/Mexico_City')::date + 3 + time '20:00') at time zone 'America/Mexico_City',((now() at time zone 'America/Mexico_City')::date + 3 + time '22:00') at time zone 'America/Mexico_City'); raise notice 'FALLA'; exception when exclusion_violation then raise notice '10 OK traslape bloqueado: %', sqlerrm; end $$;
-- 11) B no puede cancelar la reserva de A
update reservas set estado='cancelada' where unidad_id='10000000-0000-0000-0000-000000000001';
select '11 reservas de A aún confirmadas (esperado 1): ' || count(*) from reservas where estado='confirmada';
-- 12) pánico: B dispara, no puede duplicar, A la ve, guardia la atiende
insert into alertas_panico(perfil_id,unidad_id) values (auth.uid(),'10000000-0000-0000-0000-000000000003');
do $$ begin insert into alertas_panico(perfil_id) values (auth.uid()); raise notice 'FALLA'; exception when others then raise notice '12a OK segunda alerta bloqueada: %', sqlerrm; end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select '12b A ve alertas activas: ' || count(*) from alertas_panico where estado='activa';
do $$ begin perform cerrar_alerta((select id from alertas_panico limit 1),'atendida'); raise notice 'FALLA: A cerró alerta ajena'; exception when others then raise notice '12c OK A no cierra alerta ajena: %', sqlerrm; end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select cerrar_alerta((select id from alertas_panico limit 1),'atendida','rondín, todo bien');
select '12d estado: ' || estado || ' por guardia: ' || (atendida_por='00000000-0000-0000-0000-00000000000c') from alertas_panico;
-- 13) residente no altera columnas del pase salvo revocar
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin update pases set usos_max = 999; raise notice 'FALLA'; exception when others then raise notice '13 OK no edita usos_max: %', sqlerrm; end $$;
update pases set revocado_el = now() where tipo='recurrente';
select '13b revocado: ' || count(*) from pases where revocado_el is not null;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select '14 filas de saldos para A (esperado 2: unidades 7 y 8): ' || string_agg(numero, ',' order by numero) from saldos_unidad;
select set_config('t.tok3', crear_pase('10000000-0000-0000-0000-000000000001','recurrente','Limpieza','limpieza', now()-interval '1 day', now()+interval '90 days', array[1,2,3,4,5,6,7], '00:00','23:59:59','\\xffd8ff'::bytea, null, 'image/jpeg'), false) is not null as t3 \gset
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select '15a recurrente en su horario: ' || permitido || ' / ' || motivo || ' / foto ' || tiene_foto from validar_pase(current_setting('t.tok3'));
select '15b recurrente segunda vez el mismo día: ' || permitido from validar_pase(current_setting('t.tok3'));
-- 16) rotar QR: el anterior deja de servir, el nuevo sí; otra unidad no puede rotar
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select set_config('t.tok4', crear_pase('10000000-0000-0000-0000-000000000001','unico','Visita Rota',null, now()-interval '1 hour', now()+interval '2 hours'), false) is not null as t4 \gset
select set_config('t.tok5', rotar_token_pase((select id from pases where nombre_visitante='Visita Rota')), false) is not null as t5 \gset
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin perform rotar_token_pase((select id from pases where nombre_visitante='Visita Rota')); raise notice 'FALLA'; exception when others then raise notice '16a OK otra unidad no rota: %', sqlerrm; end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select '16b QR viejo: ' || permitido || ' / ' || motivo from validar_pase(current_setting('t.tok4'));
select '16c QR nuevo: ' || permitido || ' / ' || motivo from validar_pase(current_setting('t.tok5'));
-- 17) pase recurrente sin foto se rechaza; de más de un año también
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin perform crear_pase('10000000-0000-0000-0000-000000000001','recurrente','Sin Foto',null, now(), now()+interval '30 days', array[1], '08:00','12:00'); raise notice 'FALLA'; exception when others then raise notice '17a OK sin foto rechazado: %', sqlerrm; end $$;
do $$ begin perform crear_pase('10000000-0000-0000-0000-000000000001','recurrente','Largo',null, now(), now()+interval '400 days', array[1], '08:00','12:00','\xffd8ff'::bytea, null, 'image/jpeg'); raise notice 'FALLA'; exception when others then raise notice '17b OK: %', sqlerrm; end $$;
-- 18) tomar y tipificar alertas
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
insert into alertas_panico(perfil_id,unidad_id) values (auth.uid(),'10000000-0000-0000-0000-000000000003');
select tipo_alerta((select id from alertas_panico where estado='activa'), 'intruso');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin perform tipo_alerta((select id from alertas_panico where estado='activa'), 'medica'); raise notice 'FALLA'; exception when others then raise notice '18a OK otro no cambia el tipo: %', sqlerrm; end $$;
do $$ begin perform tomar_alerta((select id from alertas_panico where estado='activa')); raise notice 'FALLA'; exception when others then raise notice '18b OK residente no toma alerta: %', sqlerrm; end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select tomar_alerta((select id from alertas_panico where estado='activa'));
select '18c tipo y quien atiende: ' || tipo || ' / ' || (atendida_por = auth.uid()) || ' / ' || estado from alertas_panico where estado='activa';
