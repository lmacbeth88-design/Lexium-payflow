#!/bin/bash
# Arranque persistente de PayFlow en localhost
# Backend: uvicorn en puerto 4000
# Dashboard: Next.js dev en puerto 3000

set -e

CORE="/home/l88macbeth/Documentos/pey flow/apps/core-backend"
DASH="/home/l88macbeth/Documentos/pey flow/apps/admin-dashboard"
VENV="$CORE/.venv/bin/python"

# 1. Backend (uvicorn) en puerto 4000
cd "$CORE"
nohup "$VENV" -m uvicorn src.main:app --host 0.0.0.0 --port 4000 > /tmp/backend.log 2>&1 &
BACKEND_PID=$!
echo "Backend (uvicorn) iniciado, PID=$BACKEND_PID"

# 2. Dashboard (Next.js dev) en puerto 3000
cd "$DASH"
nohup env PORT=3000 node_modules/.bin/next dev > /tmp/dashboard.log 2>&1 &
DASH_PID=$!
echo "Dashboard (next dev) iniciado, PID=$DASH_PID"

# Esperar a que ambos respondan
echo "Esperando a que los servicios estén listos..."
for i in $(seq 1 30); do
  if curl -s --max-time 2 http://localhost:4000/api/salud > /dev/null 2>&1; then
    echo "Backend: OK"
    break
  fi
  sleep 1
done

for i in $(seq 1 30); do
  if curl -s --max-time 2 -o /dev/null http://localhost:3000/ > /dev/null 2>&1; then
    echo "Dashboard: OK"
    break
  fi
  sleep 1
done

echo "Ambos servicios iniciados."
