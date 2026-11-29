@echo off
cd /d "%~dp0"
node "%~dp0scripts\portable.mjs" remove-pulse
pause
