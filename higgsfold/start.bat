@echo off
cd /d "%~dp0"
title Higgsfold
where node >nul 2>nul
if errorlevel 1 (
  echo Khassek Node.js. Ghadi n7ell lik lpage: nzzel "LTS", installih, o 3awd cliki hna.
  start "" https://nodejs.org/en/download
  pause
  exit /b
)
node start.js
pause
