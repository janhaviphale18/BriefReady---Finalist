@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or newer is required. Install Node.js and run this file again.
  pause
  exit /b 1
)
start "BriefReady Server" /D "%~dp0" cmd /k node backend\server.mjs
timeout /t 2 /nobreak >nul
start "" http://localhost:4173
echo BriefReady server started. Close the server window to stop it.
