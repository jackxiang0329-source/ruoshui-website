@echo off
setlocal
cd /d "%~dp0..\.."
where pnpm >nul 2>nul
if errorlevel 1 goto failed
call pnpm install --frozen-lockfile
if errorlevel 1 goto failed
call pnpm build:study
if errorlevel 1 goto failed
pushd dist-study
call npx --yes wrangler@4.163.0 pages deploy . --project-name=sqrs
set "SQRS_DEPLOY_RESULT=%errorlevel%"
popd
if not "%SQRS_DEPLOY_RESULT%"=="0" goto failed
echo Check the deployment URL printed by Wrangler.
pause
exit /b 0

:failed
echo Deployment did not complete. Check the error above.
pause
exit /b 1
