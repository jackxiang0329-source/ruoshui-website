@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0REPAIR-RHMATH-D1.ps1"
set "rc=%ERRORLEVEL%"
echo Exit code: %rc%
pause
exit /b %rc%
