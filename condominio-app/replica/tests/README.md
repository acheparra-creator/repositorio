# Pruebas del esquema

Prueban en un Postgres local las reglas de seguridad de `../schema.sql`.
`auth_stub.sql` imita lo mínimo de Supabase (`auth.users`, `auth.uid()`, rol `authenticated`).
Todos los datos son ficticios.

```bash
createdb condo_test
cat auth_stub.sql ../schema.sql | psql -v ON_ERROR_STOP=1 -d condo_test
psql -d condo_test < seguridad_test.sql
```

Cada línea debe decir OK o mostrar el valor esperado. Si aparece FALLA, una regla se rompió.

## Finanzas

```bash
createdb condo_fin
cat auth_stub.sql ../schema.sql | psql -v ON_ERROR_STOP=1 -d condo_fin
psql -d condo_fin < finanzas_test.sql   # cada línea dice OK o FALLA
```

## Todas de una vez

```bash
PGHOST=localhost PGUSER=postgres PGPASSWORD=... ./correr.sh   # seguridad, finanzas, avisos y reservas, reportes y familia
```
