@echo off
cd /d "%~dp0"
title Higgsfold
if not exist "start.js" goto zip
if not exist "public\app.css" goto zip
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "process.exit(parseInt(process.versions.node)>=20?0:1)"
if errorlevel 1 goto nonode
node start.js
pause
exit /b

:zip
echo.
echo   Fekk l zip 9bl: click droit 3la Higgsfold.zip, mn b3d "Extraire tout".
echo   Mn b3d 7ell dossier jdid o cliki 3la start.bat li fih.
echo.
pause
exit /b

:nonode
echo.
echo   Khassek Node.js version 20 wla kter. Ghadi n7ell lik lpage.
echo   Nzzel "LTS", installih, sedd had lfenetre, o 3awd cliki 3la start.bat.
echo.
start "" https://nodejs.org/en/download
pause
exit /b
