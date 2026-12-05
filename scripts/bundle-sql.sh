#!/usr/bin/env bash
# Une todas las migraciones en supabase/instalar.sql para pegarlas de una vez
# en el SQL Editor de Supabase (alternativa a usar la CLI de Supabase).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/supabase/instalar.sql"
{
  echo "-- ARCHIVO GENERADO por scripts/bundle-sql.sh — no editar a mano."
  echo "-- Pegar completo en Supabase → SQL Editor → Run (solo la primera vez, en un proyecto vacío)."
  for f in "$ROOT"/supabase/migrations/*.sql; do
    echo; echo "-- >>> $(basename "$f")"; cat "$f"
  done
} > "$OUT"
echo "Generado: supabase/instalar.sql"
