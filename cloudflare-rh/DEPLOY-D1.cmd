@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 LTS. & pause & exit /b 1)
call npx --yes wrangler@4 whoami
if errorlevel 1 (
 call npx --yes wrangler@4 login
 if errorlevel 1 goto fail
)
echo Create or reuse dedicated D1 database: ruoshui-rh-data
call npx --yes wrangler@4 d1 create ruoshui-rh-data
if errorlevel 1 echo If it already exists, copy the UUID from the list below.
call npx --yes wrangler@4 d1 list
set /p DBID=Enter ruoshui-rh-data database UUID: 
node scripts\setup-d1.mjs "%DBID%" || goto fail
call npx --yes wrangler@4 d1 execute ruoshui-rh-data --remote --file schema.sql --config wrangler.d1.jsonc
if errorlevel 1 goto fail
call npx --yes wrangler@4 deploy --config wrangler.d1.jsonc
if errorlevel 1 goto fail
echo Published with 15-minute cron. First run may take time. See /api/status.
pause
exit /b 0
:fail
echo Deployment failed. Review actual error above.
pause
exit /b 1
