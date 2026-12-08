#!/usr/bin/env bash
set -e
echo ""
echo "========================================"
echo "  PS6 AI - Beyond Intelligence (Local)"
echo "========================================"
echo ""
if [ ! -d "node_modules" ]; then
  echo "[1/3] Installing dependencies..."
  npm install
fi
echo "[2/3] Building speed-optimized production bundle..."
npm run build
echo "[3/3] Starting PS6 AI on your local network..."
NODE_ENV=production npx tsx server.ts
