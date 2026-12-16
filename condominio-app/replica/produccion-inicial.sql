-- Datos iniciales de PRODUCCIÓN: solo las 61 casas. Sin nombres de personas.
-- Córrelo una vez en Supabase (SQL Editor), después de schema.sql.
insert into unidades (numero, referencia_pago)
select g::text, 'CASA' || lpad(g::text, 2, '0') from generate_series(1, 61) g
on conflict do nothing;

-- Primera cuenta de administración. Antes, en Supabase: Authentication > Users >
-- Add user > Create new user, con tu correo y "Auto Confirm User". Copia su UID
-- y reemplaza los dos valores de abajo:
-- insert into perfiles (id, nombre, rol) values ('PEGA-AQUI-EL-UID', 'Tu nombre', 'admin');
