@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Install Node 18+ first.
  pause
  exit /b 1
)
echo Starting Draw & Guess LAN server...
start "" http://localhost:8787/
node server\lan-server.js
pause