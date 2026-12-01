#!/usr/bin/env bash
# ==============================================================================
# SohCahToa FMIP v3.0 — One-Command Oracle Cloud (Ubuntu 24.04) 24/7 Deployer
# Works natively on Oracle Always Free Ampere A1 (ARM64) and x86_64 VMs.
# ==============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/fmip}"
REPO_URL="https://github.com/Dahray/FINANCIAL-MARKETS-INTELLIGENC-AGENT.git"

echo "=============================================================================="
echo " SOHCAHTOA FMIP v3.0 — ORACLE CLOUD 24/7 PRODUCTION DEPLOYMENT"
echo "=============================================================================="

# 1. Install Docker Engine & Docker Compose plugin if missing
if ! command -v docker >/dev/null 2>&1; then
  echo "[1/7] Installing Docker Engine & Compose plugin..."
  sudo apt-get update -y
  sudo apt-get install -y ca-certificates curl git gnupg
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
  echo "Docker installed. Using sudo docker for this initial run..."
  DOCKER="sudo docker"
else
  echo "[1/7] Docker already installed: $(docker --version)"
  if docker ps >/dev/null 2>&1; then
    DOCKER="docker"
  else
    DOCKER="sudo docker"
  fi
fi

# 2. Open ports 80 & 443 in Oracle Ubuntu iptables (required in addition to OCI Security List)
echo "[2/7] Configuring Oracle Ubuntu firewall (ports 80 & 443 open; DB/Redis/n8n locked private)..."
if command -v iptables >/dev/null 2>&1; then
  sudo iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
  sudo iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
  if command -v netfilter-persistent >/dev/null 2>&1; then
    sudo netfilter-persistent save || true
  fi
fi

# 3. Clone or pull latest SohCahToa FMIP repository
echo "[3/7] Syncing repository at $APP_DIR..."
if [ ! -d "$APP_DIR/.git" ]; then
  git clone "$REPO_URL" "$APP_DIR"
else
  git -C "$APP_DIR" pull origin main
fi
cd "$APP_DIR"
mkdir -p storage/reports/pdf storage/reports/excel secrets

# 4. Verify .env exists
if [ ! -f "$APP_DIR/.env" ]; then
  echo ""
  echo "ERROR: $APP_DIR/.env not found!"
  echo "Please copy your local .env from your PC first using:"
  echo "  scp -i <your-oracle.key> .env ubuntu@<ORACLE_PUBLIC_IP>:~/fmip/.env"
  exit 1
fi

# 5. Build and launch all 7 hardened production containers (PostgreSQL, Redis, Backend, Worker, Frontend, n8n, Caddy)
echo "[4/7] Building and starting 24/7 Docker stack (PostgreSQL, Redis, Backend, Worker, Frontend, n8n, Caddy)..."
$DOCKER compose -f docker-compose.yml -f docker-compose.prod.yml --profile full up -d --build

echo "[5/7] Waiting for fmip_backend to become healthy..."
for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8000/health >/dev/null 2>&1; then
    echo "  -> fmip_backend is HEALTHY!"
    break
  fi
  sleep 3
done

# 6. Import & activate all 6 n8n scheduled workflows (routed to internal http://backend:8000)
echo "[6/7] Importing and activating all 6 n8n automation workflows..."
sleep 5
for wf in n8n/workflows/*.json; do
  base="$(basename "$wf")"
  $DOCKER exec fmip_n8n sh -c "sed 's|http://host.docker.internal:8000|http://backend:8000|g' /workflows/$base > /tmp/$base && n8n import:workflow --input=/tmp/$base" || true
done
WF_IDS=$($DOCKER exec fmip_n8n n8n list:workflow | cut -d'|' -f1)
for id in $WF_IDS; do
  $DOCKER exec fmip_n8n n8n publish:workflow --id="$id" || true
done
$DOCKER restart fmip_n8n

# 7. Run initial live market & macro ingestion + generate latest verified report into PostgreSQL
echo "[7/7] Running initial live ingestion & verifying Executive Dashboard..."
$DOCKER exec fmip_backend python -c "
from sqlalchemy.orm import Session
from app.db.session import get_engine
from app.services.ingestion_service import IngestionService
from app.agents.graph import run_full_multi_agent_research_cycle

with Session(get_engine()) as db:
    res = IngestionService.run_live_ingestion_cycle(db)
    print('LIVE INGESTION:', res.get('market_ingestion'), res.get('macro_ingestion'))
    rpt, _ = run_full_multi_agent_research_cycle(db)
    print('VERIFIED REPORT SAVED:', rpt.report_code)
"

PUBLIC_IP=$(curl -fsS https://api.ipify.org 2>/dev/null || echo "<YOUR_ORACLE_PUBLIC_IP>")
echo ""
echo "=============================================================================="
echo " DEPLOYMENT COMPLETE — SOHCAHTOA FMIP v3.0 IS LIVE 24/7 ON ORACLE CLOUD!"
echo "=============================================================================="
echo " Public Dashboard : http://$PUBLIC_IP/overview"
echo " Health Check     : http://$PUBLIC_IP/backend-health"
echo " Private n8n UI   : SSH tunnel -> ssh -i <key> -L 5678:127.0.0.1:5678 ubuntu@$PUBLIC_IP"
echo "                    Then open  -> http://localhost:5678"
echo "=============================================================================="
