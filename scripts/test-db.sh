#!/usr/bin/env bash
# Prueba las migraciones en un Postgres local temporal (no toca Supabase).
# Uso: scripts/test-db.sh   (requiere Postgres 15+ instalado: initdb, pg_ctl, psql)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(dirname "$(command -v postgres || ls /usr/lib/postgresql/*/bin/postgres | tail -1)")}"
DIR="$(mktemp -d)"; PORT="${PORT:-54329}"
if [ "$(id -u)" = 0 ]; then chown -R postgres "$DIR"; RUN="su postgres -c"; else RUN="bash -c"; fi
trap '$RUN "\"$PGBIN/pg_ctl\" -D \"$DIR\" stop -m fast" >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
$RUN "'$PGBIN/initdb' -D '$DIR' -U postgres -A trust >/dev/null"
$RUN "'$PGBIN/pg_ctl' -D '$DIR' -o '-p $PORT -k $DIR -c timezone=UTC' -l '$DIR/log' start -w >/dev/null"
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$ROOT/supabase/tests/00_supabase_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do echo "→ $(basename "$f")"; "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f "$ROOT/supabase/seed.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/10_etapa1.sql"
