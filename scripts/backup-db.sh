#!/usr/bin/env bash
# Nightly database backup: a full pg_dump, encrypted, with old copies pruned.
#
#   DATABASE_URL        read from the environment or from .env in the app folder
#   BACKUP_DIR          where backups go (default: ./backups). Point it at a folder that is
#                       synced off this computer (Google Drive, iCloud, Dropbox) so a lost
#                       or broken disk does not take the backups with it.
#   BACKUP_PASSPHRASE   if set, each file is encrypted with AES-256 (openssl). Keep the
#                       passphrase somewhere safe outside this computer: without it the
#                       backups cannot be restored.
#   BACKUP_KEEP_DAYS    delete backups older than this (default 30)
#
# Run by hand:  npm run db:backup
# Restore:      npm run db:restore -- backups/dental-2026-12-02-0200.dump.enc
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -z "${DATABASE_URL:-}" ] && [ -f .env ]; then
  DATABASE_URL="$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"
fi
if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is not set" >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR" 2>/dev/null || true

stamp="$(date +%Y-%m-%d-%H%M)"
file="$BACKUP_DIR/dental-$stamp.dump"

# Strip Prisma-only query parameters (e.g. ?schema=public) that pg_dump does not understand
PG_URL="${DATABASE_URL%%\?*}"

umask 077
pg_dump --format=custom --no-owner --dbname="$PG_URL" --file="$file"

if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$file" -out "$file.enc" -pass env:BACKUP_PASSPHRASE
  rm -f "$file"
  file="$file.enc"
fi

# A backup that cannot be read is no backup: check the archive's table of contents
if [ "${file%.enc}" = "$file" ]; then
  pg_restore --list "$file" > /dev/null
fi

find "$BACKUP_DIR" -name 'dental-*.dump*' -type f -mtime "+$KEEP_DAYS" -delete

echo "Backup written: $file ($(du -h "$file" | cut -f1))"
