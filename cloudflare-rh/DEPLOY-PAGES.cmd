@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 LTS. & pause & exit /b 1)
node scripts\build-pages.mjs || goto fail
call npx --yes wrangler@4 whoami
if errorlevel 1 (
 call npx --yes wrangler@4 login
 if errorlevel 1 goto fail
)
call npx --yes wrangler@4 pages deploy dist-pages --project-name ruoshui-rh --branch main
if errorlevel 1 goto fail
pause
exit /b 0
:fail
echo Deployment failed. Review the error above.
pause
exit /b 1
