#!/usr/bin/env bash
# ==============================================================================
# One-Command Branded HTTPS Domain Enabler (Caddy + Automatic Let's Encrypt SSL)
# Usage: bash ~/fmip/scripts/enable_domain_https.sh research.sohcahtoa.com
# Prerequisite: DNS A-record pointing domain -> 140.238.91.71 & Oracle ports 80/443 open.
# ==============================================================================
set -euo pipefail

DOMAIN="${1:-}"
if [ -z "$DOMAIN" ]; then
  echo "Usage: bash ~/fmip/scripts/enable_domain_https.sh <your-subdomain.sohcahtoa.com>"
  exit 1
fi

APP_DIR="${APP_DIR:-$HOME/fmip}"
cd "$APP_DIR"

if grep -q '^SITE_ADDRESS=' .env; then
  sed -i "s|^SITE_ADDRESS=.*|SITE_ADDRESS=${DOMAIN}|g" .env
else
  echo "" >> .env
  echo "SITE_ADDRESS=${DOMAIN}" >> .env
fi

sudo docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile full up -d --force-recreate caddy
echo "Caddy updated for https://${DOMAIN} — Let's Encrypt certificate will auto-provision within 15 seconds."
