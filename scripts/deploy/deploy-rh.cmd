@echo off
setlocal
cd /d "%~dp0..\.."
where node >nul 2>nul || (echo Install Node.js 22 LTS first. & pause & exit /b 1)
echo Set CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and RHMATH_D1_DATABASE_ID in environment.
echo For source archive set RHMATH_RELEASE_REVISION to full Git commit SHA.
node scripts\deploy\deploy-rh-token.mjs || goto fail
choice /C YN /M "Build, migrate the verified production DB and publish rhmath"
if errorlevel 2 exit /b 0
node scripts\deploy\deploy-rh-token.mjs --deploy || goto fail
echo Production read-only acceptance passed. Agent and Lean require separate tests.
pause
exit /b 0
:fail
echo Deployment or acceptance failed. Review errors.
pause
exit /b 1
