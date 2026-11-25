@echo off
setlocal
cd /d "%~dp0..\.."
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22.12 or newer first.
  goto :failed
)
where pnpm >nul 2>nul
if errorlevel 1 (
  echo Install pnpm first: npm install --global pnpm@11.25.0
  goto :failed
)
call pnpm install --frozen-lockfile
if errorlevel 1 goto :failed
call pnpm build
if errorlevel 1 goto :failed
call npx --yes wrangler@4.163.0 pages deploy dist
if errorlevel 1 goto :failed
echo.
echo Open your deployment URL and configure model secrets in Cloudflare.
pause
exit /b 0

:failed
echo.
echo The deployment did not finish. See the error above.
pause
exit /b 1
