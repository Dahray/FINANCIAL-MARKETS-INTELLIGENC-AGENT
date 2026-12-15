#!/usr/bin/env bash
# ==============================================================================
# Automated Daily PostgreSQL Backup Script for SohCahToa FMIP (14-Day Retention)
# ==============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/fmip}"
BACKUP_DIR="$APP_DIR/storage/backups"
mkdir -p "$BACKUP_DIR"

STAMP="$(date -u +%Y-%m-%d_%H%M)"
OUT_FILE="$BACKUP_DIR/fmip_${STAMP}.sql.gz"

# Load Postgres credentials from .env if available
if [ -f "$APP_DIR/.env" ]; then
  PG_USER="$(grep -E '^POSTGRES_USER=' "$APP_DIR/.env" | cut -d'=' -f2 | tr -d '\r\"'\''' || echo fmip_user)"
  PG_DB="$(grep -E '^POSTGRES_DB=' "$APP_DIR/.env" | cut -d'=' -f2 | tr -d '\r\"'\''' || echo fmip_intelligence)"
else
  PG_USER="fmip_user"
  PG_DB="fmip_intelligence"
fi
PG_USER="${PG_USER:-fmip_user}"
PG_DB="${PG_DB:-fmip_intelligence}"

sudo docker exec fmip_timescaledb pg_dump -U "$PG_USER" -d "$PG_DB" | gzip > "$OUT_FILE"

# Verify backup is non-empty
if [ ! -s "$OUT_FILE" ]; then
  echo "ERROR: Backup file $OUT_FILE is empty!" >&2
  exit 1
fi

# Retain only last 14 days of backups
find "$BACKUP_DIR" -name "fmip_*.sql.gz" -type f -mtime +14 -delete
echo "Backup verified: $OUT_FILE ($(du -h "$OUT_FILE" | cut -f1))"
