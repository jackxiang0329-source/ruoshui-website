@echo off
setlocal
cd /d "%~dp0..\.."
where node >nul 2>nul || (echo Install Node.js 22 LTS first. & pause & exit /b 1)
where pnpm >nul 2>nul || (echo Install pnpm 10 first. & pause & exit /b 1)
call pnpm install --frozen-lockfile || goto fail
node scripts\build-rh.mjs || goto fail
call npx --yes wrangler@4 whoami
if errorlevel 1 (
 call npx --yes wrangler@4 login
 if errorlevel 1 goto fail
)
echo Publish ONLY rhmath Pages project, production branch main.
call npx --yes wrangler@4 pages deploy dist-rh --project-name rhmath --branch main
if errorlevel 1 goto fail
echo Verify production: https://rhmath.pages.dev/
pause
exit /b 0
:fail
echo Deployment failed. Review the error above.
pause
exit /b 1
