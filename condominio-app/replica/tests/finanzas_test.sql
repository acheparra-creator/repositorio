-- Pruebas de finanzas. Base nueva: cat auth_stub.sql ../schema.sql | psql -d condo_fin
-- Cada prueba imprime "OK" o "FALLA". Datos ficticios.
\set QUIET 1
\set ON_ERROR_STOP 0
\pset format unaligned
\pset tuples_only on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-0000000000ad'),('00000000-0000-0000-0000-0000000000cc'),('00000000-0000-0000-0000-00000000000c');
insert into perfiles(id,nombre,rol) values
 ('00000000-0000-0000-0000-00000000000a','Residente A','residente'),
 ('00000000-0000-0000-0000-00000000000b','Residente B','residente'),
 ('00000000-0000-0000-0000-0000000000ad','Admin','admin'),
 ('00000000-0000-0000-0000-0000000000cc','Comité','comite'),
 ('00000000-0000-0000-0000-00000000000c','Guardia','guardia');
insert into unidades(id,numero) values ('10000000-0000-0000-0000-000000000001','7'),('10000000-0000-0000-0000-000000000002','8'),('10000000-0000-0000-0000-000000000003','23');
insert into membresias(unidad_id,perfil_id,tipo) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','titular'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','titular'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000b','titular');

create function pg_temp.esperar(nombre text, obtenido anyelement, esperado anyelement) returns text
language sql as $$ select case when obtenido is not distinct from esperado then 'OK ' || nombre
  else 'FALLA ' || nombre || ': obtuve ' || coalesce(obtenido::text,'null') || ', esperaba ' || coalesce(esperado::text,'null') end $$;

set role authenticated;

-- F1 sin monto de cuota no se emite
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
do $$ begin perform emitir_cuotas('2026-11-01'); raise notice 'FALLA F1 emitió sin monto'; exception when others then raise notice 'OK F1 sin monto: %', sqlerrm; end $$;

-- F2 un residente no cambia ajustes; el admin sí
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
update ajustes set cuota_centavos = 1;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
select pg_temp.esperar('F2 residente no cambia la cuota', (select cuota_centavos from ajustes), 0::bigint);
update ajustes set cuota_centavos = 150000, dia_vence = 10, clabe = '000000000000000000';
do $$ begin update ajustes set clabe = '123'; raise notice 'FALLA F2b CLABE inválida aceptada'; exception when others then raise notice 'OK F2b CLABE de 18 dígitos'; end $$;

-- F3 emitir noviembre y diciembre; repetir no duplica
select pg_temp.esperar('F3 emite 3 cuotas de noviembre', emitir_cuotas('2026-11-15'), 3);
select pg_temp.esperar('F3b repetir no duplica', emitir_cuotas('2026-11-01'), 0);
select pg_temp.esperar('F3c diciembre', emitir_cuotas('2026-12-01'), 3);
select pg_temp.esperar('F3d vence el día 10', (select vence_el from cargos where periodo = '2026-12-01' limit 1), '2026-12-10'::date);

-- F4 un residente no emite cuotas ni crea cargos
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin perform emitir_cuotas('2027-01-01'); raise notice 'FALLA F4'; exception when others then raise notice 'OK F4 residente no emite: %', sqlerrm; end $$;
do $$ begin perform crear_cargo(null,'multa','Multa',100,'2026-12-31'); raise notice 'FALLA F4b'; exception when others then raise notice 'OK F4b residente no crea cargos: %', sqlerrm; end $$;
do $$ begin perform aplicar_credito('10000000-0000-0000-0000-000000000001'); raise notice 'FALLA F4c aplicar_credito expuesta'; exception when others then raise notice 'OK F4c aplicar_credito no se puede llamar: %', sqlerrm; end $$;

-- F5 A sube un comprobante pendiente de su casa 7; no puede subirlo ya aprobado
insert into pagos(unidad_id,monto_centavos,pagado_el,metodo,referencia,subido_por,comprobante,comprobante_tipo)
 values ('10000000-0000-0000-0000-000000000001',200000,'2026-12-05','transferencia','SPEI 123',auth.uid(),'\x25504446'::bytea,'application/pdf');
do $$ begin insert into pagos(unidad_id,monto_centavos,pagado_el,metodo,estado,subido_por) values ('10000000-0000-0000-0000-000000000001',999999,'2026-12-05','efectivo','aprobado',auth.uid()); raise notice 'FALLA F5 se autoaprobó'; exception when others then raise notice 'OK F5 no se autoaprueba'; end $$;
do $$ begin update pagos set estado='aprobado'; if exists (select 1 from pagos where estado='aprobado') then raise notice 'FALLA F5b'; else raise notice 'OK F5b no aprueba editando'; end if; end $$;
select pg_temp.esperar('F5c pendiente no cambia el saldo', (select saldo_centavos from saldos_unidad where numero='7'), 300000::bigint);

-- F6 B no ve el pago de A
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select pg_temp.esperar('F6 B no ve pagos de la 7', (select count(*) from pagos), 0::bigint);
select pg_temp.esperar('F6b B solo ve sus cargos', (select count(*) from cargos_estado), 2::bigint);

-- F7 rechazar exige motivo; aprobar aplica a lo más antiguo
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
do $$ begin perform revisar_pago((select id from pagos limit 1), false, ''); raise notice 'FALLA F7'; exception when others then raise notice 'OK F7 rechazo sin motivo: %', sqlerrm; end $$;
select revisar_pago((select id from pagos limit 1), true);
select pg_temp.esperar('F7b noviembre pagado', (select estado from cargos_estado where numero='7' and periodo='2026-11-01'), 'pagado');
select pg_temp.esperar('F7c diciembre parcial con 500 pendientes', (select pendiente_centavos from cargos_estado where numero='7' and periodo='2026-12-01'), 100000::bigint);
select pg_temp.esperar('F7d saldo de la 7', (select saldo_centavos from saldos_unidad where numero='7'), 100000::bigint);
do $$ begin perform revisar_pago((select id from pagos limit 1), false, 'otra vez'); raise notice 'FALLA F7e'; exception when others then raise notice 'OK F7e no se revisa dos veces: %', sqlerrm; end $$;

-- F8 pago adelantado: queda a favor y se aplica al emitir enero
select registrar_pago('10000000-0000-0000-0000-000000000003', 450000, '2026-12-02', 'efectivo', 'recibo 1') is not null;
select pg_temp.esperar('F8 la 23 con saldo a favor', (select saldo_centavos from saldos_unidad where numero='23'), -150000::bigint);
select emitir_cuotas('2027-01-01');
select pg_temp.esperar('F8b enero de la 23 ya pagado', (select estado from cargos_estado where numero='23' and periodo='2027-01-01'), 'pagado');
select pg_temp.esperar('F8c nada aplicado de más', (select sum(ap.monto_centavos) from aplicaciones_pago ap join pagos p on p.id = ap.pago_id where p.unidad_id = '10000000-0000-0000-0000-000000000003'), 450000::numeric);

-- F9 extraordinaria a algunas casas; cancelar libera lo aplicado
select pg_temp.esperar('F9 extraordinaria a 2 casas', crear_cargo(array['10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003']::uuid[], 'extraordinaria', 'Pintura de fachada', 80000, '2027-01-31'), 2);
select pg_temp.esperar('F9b la 7 no la recibe', (select count(*) from cargos where concepto='Pintura de fachada' and unidad_id='10000000-0000-0000-0000-000000000001'), 0::bigint);
select cancelar_cargo((select id from cargos where unidad_id='10000000-0000-0000-0000-000000000003' and periodo='2026-11-01'));
select pg_temp.esperar('F9c al cancelar noviembre, la 23 reacomoda: pintura queda pagada', (select estado from cargos_estado where numero='23' and concepto='Pintura de fachada'), 'pagado');
select pg_temp.esperar('F9d saldo de la 23 tras cancelar', (select saldo_centavos from saldos_unidad where numero='23'), -70000::bigint);

-- F10 resumen: residentes ven totales; guardia no
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select pg_temp.esperar('F10 ingresos de diciembre', (select ingresos_centavos from resumen_finanzas('2026-12-01','2026-12-31')), 650000::bigint);
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
do $$ begin perform resumen_finanzas('2026-12-01','2026-12-31'); raise notice 'FALLA F10b guardia ve finanzas'; exception when others then raise notice 'OK F10b guardia no ve finanzas'; end $$;
select pg_temp.esperar('F10c guardia no ve cargos', (select count(*) from cargos), 0::bigint);

-- F11 egresos: el admin registra, los residentes los ven, no los editan
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
insert into egresos(concepto,categoria,proveedor,monto_centavos,pagado_el,registrado_por) values ('Sueldo vigilancia','vigilancia','Empresa ficticia',1200000,'2026-12-15',auth.uid());
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select pg_temp.esperar('F11 residente ve egresos', (select count(*) from egresos), 1::bigint);
update egresos set monto_centavos = 1;
select pg_temp.esperar('F11b residente no edita egresos', (select monto_centavos from egresos), 1200000::bigint);
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000cc';
do $$ begin insert into egresos(concepto,categoria,monto_centavos,pagado_el) values ('x','x',1,'2026-12-01'); raise notice 'FALLA F11c comité registró'; exception when others then raise notice 'OK F11c comité solo consulta'; end $$;
select pg_temp.esperar('F11d comité ve morosidad de todas', (select count(distinct unidad_id) from cargos_estado), 3::bigint);

-- F12 comprobante de más de 1 MB rechazado
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin insert into pagos(unidad_id,monto_centavos,pagado_el,metodo,subido_por,comprobante,comprobante_tipo) values ('10000000-0000-0000-0000-000000000001',100,'2026-12-05','transferencia',auth.uid(), decode(repeat('00', 1048577),'hex'),'image/jpeg'); raise notice 'FALLA F12'; exception when others then raise notice 'OK F12 comprobante de más de 1 MB rechazado'; end $$;
