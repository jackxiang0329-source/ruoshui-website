@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 LTS first. & pause & exit /b 1)
where npx >nul 2>nul || (echo Install npm first. & pause & exit /b 1)
node --check src\worker.js || goto fail
node --check public\app.js || goto fail
call npx --yes wrangler@4 whoami
if errorlevel 1 (
  call npx --yes wrangler@4 login
  if errorlevel 1 goto fail
)
call npx --yes wrangler@4 pages deploy public --project-name ruoshui-rh --branch main
if errorlevel 1 goto fail
echo Published. Open the URL shown by Wrangler.
pause
exit /b 0
:fail
echo Failed. Review the actual error above.
pause
exit /b 1
