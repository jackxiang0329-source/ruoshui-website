@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0DEPLOY-RHMATH.ps1"
set "result=%ERRORLEVEL%"
echo Exit code: %result%
pause
exit /b %result%
