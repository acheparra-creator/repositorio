#!/usr/bin/env bash
# Corre las pruebas de la base, cada una en una base nueva y temporal.
#   PGHOST=localhost PGUSER=postgres PGPASSWORD=... ./correr.sh
set -uo pipefail
cd "$(dirname "$0")"
fallas=0
for t in seguridad finanzas comunidad reportes; do
  db="prueba_${t}_$$"
  createdb "$db" || exit 1
  cat auth_stub.sql ../schema.sql | psql -q -v ON_ERROR_STOP=1 -d "$db" >/dev/null 2>&1 || { echo "$t: el esquema no cargó"; dropdb "$db"; exit 1; }
  r=$(psql -d "$db" < "${t}_test.sql" 2>&1)
  ok=$(grep -c "OK" <<<"$r"); mal=$(grep -cE "FALLA|ERROR" <<<"$r")
  echo "$t: $ok OK, $mal fallas"
  grep -E "FALLA|ERROR" <<<"$r" | head -10
  fallas=$((fallas + mal))
  dropdb "$db"
done
exit $((fallas > 0))
