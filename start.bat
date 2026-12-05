@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Telecharge la version LTS : https://nodejs.org
  start https://nodejs.org
  pause
  exit /b 1
)
node launch.mjs %*
if errorlevel 1 pause
