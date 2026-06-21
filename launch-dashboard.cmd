@echo off
title Guzmmelier - Store Console
cd /d "%~dp0"

echo ============================================
echo    Guzmmelier - Store Console
echo ============================================
echo.
echo  This window keeps the store dashboard running.
echo  Your web browser will open automatically.
echo.
echo  To STOP the dashboard, just close this window.
echo.

if not exist "node_modules" (
  echo  First-time setup: installing dependencies ^(runs once^)...
  call npm install
  echo.
)

if not exist "dist\main.js" (
  echo  Building the app ^(runs once^)...
  call npm run build
  echo.
)

if not exist ".env" (
  echo  WARNING: no .env file found in this folder.
  echo  The dashboard will still open, but Shopify data will be empty
  echo  until you add your credentials to a .env file. See .env.example.
  echo.
)

node --env-file=.env dist\main.js dashboard

echo.
echo  The dashboard has stopped. Press any key to close this window.
pause >nul
