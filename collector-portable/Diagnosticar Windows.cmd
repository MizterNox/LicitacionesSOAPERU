@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 goto missing
set "collector_root=%~dp0"
if not exist "%collector_root%scripts\portable.mjs" set "collector_root=%~dp0Recolector-LicitLens\"
if not exist "%collector_root%scripts\portable.mjs" set "collector_root=%~dp0..\"
if not exist "%collector_root%scripts\portable.mjs" goto incomplete
node "%collector_root%scripts\portable.mjs" diagnose
set "collector_exit=%errorlevel%"
pause
exit /b %collector_exit%
:incomplete
echo Falta scripts\portable.mjs. Extrae el ZIP completo antes de ejecutar.
pause
exit /b 1
:missing
echo Instala Node.js 22 o superior y vuelve a abrir este lanzador.
pause
exit /b 1
