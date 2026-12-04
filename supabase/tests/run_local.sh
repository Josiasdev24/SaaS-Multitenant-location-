#!/bin/bash
# Lance les migrations et les tests d'isolation sur un PostgreSQL LOCAL (jamais sur Supabase).
# Pré-requis : PostgreSQL 16 avec l'extension btree_gist (paquet « postgresql-contrib »).
# Usage : PGHOST=/tmp PGPORT=5544 PGUSER=postgres ./supabase/tests/run_local.sh
set -e
cd "$(dirname "$0")/.."
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists immo_test" -c "create database immo_test"
$P -d immo_test -f tests/00_supabase_stub.sql
for f in migrations/*.sql; do echo "== $f"; $P -d immo_test -f "$f"; done
echo "MIGRATIONS OK — tests d'isolation :"
psql -q -d immo_test -f tests/isolation.sql
