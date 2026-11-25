@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 22+ is required. & pause & exit /b 1)
where npx >nul 2>nul || (echo npx is required. & pause & exit /b 1)
echo Building standalone Riemann Observatory...
node scripts\build-rh.mjs
if errorlevel 1 goto fail
echo Checking Cloudflare login...
call npx --yes wrangler@4 whoami
if errorlevel 1 (
  call npx --yes wrangler@4 login
  if errorlevel 1 goto fail
)
echo Checking the separate ruoshui-rh Pages project...
echo If prompted to create it, confirm only the project named ruoshui-rh.
call npx --yes wrangler@4 pages deploy dist-rh --project-name ruoshui-rh --branch main
if errorlevel 1 goto fail
echo Deployment command completed. Check the actual URL printed by Wrangler.
echo Expected project URL: https://ruoshui-rh.pages.dev/
pause
exit /b 0
:fail
echo Build or deployment failed. Review the output above. No sqrs deployment was attempted.
pause
exit /b 1
