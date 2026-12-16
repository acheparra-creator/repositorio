#!/usr/bin/env bash
# Borra y recrea la base LOCAL de desarrollo: auth simulado + esquema + datos ficticios.
# Nunca apuntes esto a producción.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DATABASE_URL:?define DATABASE_URL en .env.local}"
case "$DATABASE_URL" in *localhost*|*127.0.0.1*) ;; *) echo "Solo para una base local" >&2; exit 1;; esac
PGOPTIONS="-c client_min_messages=warning" psql "$DATABASE_URL" -q -c "drop schema if exists public cascade; drop schema if exists auth cascade; create schema public;"
cat db/auth-stub-dev.sql ../replica/schema.sql db/seed-dev.sql | PGOPTIONS="-c client_min_messages=warning" psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1
echo "Base local lista."
