#!/usr/bin/env bash
# Restore a backup made by backup-db.sh into DATABASE_URL. This REPLACES the data there.
#   npm run db:restore -- backups/dental-2026-12-02-0200.dump.enc
# To test a backup without touching the live data, point DATABASE_URL at an empty
# database first, for example:  DATABASE_URL=postgresql://localhost/dental_restore_test
set -euo pipefail
cd "$(dirname "$0")/.."

file="${1:-}"
if [ -z "$file" ] || [ ! -f "$file" ]; then
  echo "Usage: npm run db:restore -- <backup file>" >&2
  exit 1
fi
if [ -z "${DATABASE_URL:-}" ] && [ -f .env ]; then
  DATABASE_URL="$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"
fi
PG_URL="${DATABASE_URL%%\?*}"

# Show host and database only, never the password
target="$(echo "$PG_URL" | sed -E 's#^[a-z]+://([^@]*@)?##')"
echo "This will replace the data in: $target"
read -r -p "Type RESTORE to continue: " answer
[ "$answer" = "RESTORE" ] || { echo "Cancelled"; exit 1; }

tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
if [ "${file%.enc}" != "$file" ]; then
  : "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE to decrypt this backup}"
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$file" -out "$tmp" -pass env:BACKUP_PASSPHRASE
else
  cp "$file" "$tmp"
fi

pg_restore --clean --if-exists --no-owner --dbname="$PG_URL" "$tmp"
echo "Restored $file"
