@echo off
title PS6 AI - Local Network Server
echo.
echo  ========================================
echo   PS6 AI - Beyond Intelligence (Local)
echo  ========================================
echo.
if not exist node_modules (
  echo [1/3] Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo npm install failed. Make sure Node.js 20+ is installed.
    pause
    exit /b 1
  )
)
echo [2/3] Building speed-optimized production bundle...
call npm run build
if errorlevel 1 (
  echo Build failed.
  pause
  exit /b 1
)
echo [3/3] Starting PS6 AI on your local network...
set NODE_ENV=production
call npx tsx server.ts
pause
