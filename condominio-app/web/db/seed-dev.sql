-- Datos SOLO para desarrollo local. Personas ficticias; no usar en producción.
insert into unidades (numero, referencia_pago)
select g::text, 'CASA' || lpad(g::text, 2, '0') from generate_series(1, 61) g;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000ad'),
  ('00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-000000000023'),
  ('00000000-0000-0000-0000-000000000078'),
  ('00000000-0000-0000-0000-0000000000cc');

insert into perfiles (id, nombre, rol) values
  ('00000000-0000-0000-0000-0000000000ad', 'Admin de prueba', 'admin'),
  ('00000000-0000-0000-0000-0000000000c1', 'Guardia de prueba', 'guardia'),
  ('00000000-0000-0000-0000-000000000023', 'Residente de prueba (casa 23)', 'residente'),
  ('00000000-0000-0000-0000-000000000078', 'Residente de prueba (casas 7 y 8)', 'residente'),
  ('00000000-0000-0000-0000-0000000000cc', 'Comité de prueba', 'comite');

insert into membresias (unidad_id, perfil_id, tipo)
select id, '00000000-0000-0000-0000-000000000023'::uuid, 'titular' from unidades where numero = '23'
union all
select id, '00000000-0000-0000-0000-000000000078'::uuid, 'titular' from unidades where numero in ('7', '8');
