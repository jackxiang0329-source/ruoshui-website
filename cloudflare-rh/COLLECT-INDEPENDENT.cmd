@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 LTS first. & pause & exit /b 1)
where git >nul 2>nul || (echo Install Git for Windows. & pause & exit /b 1)
set "REPO="
set /p "REPO=Enter path to existing Lean repository (without quotes): "
if not defined REPO goto fail
node scripts\collect-independent.mjs "--repo=%REPO%" --ref=HEAD --history=1 --out=public/independent-report.json
if errorlevel 1 goto fail
echo Report saved. Run START-LOCAL.cmd or DEPLOY-RHMATH.cmd to view it.
if errorlevel 1 goto fail
pause
exit /b 0
:fail
echo Failed. Review the error above.
pause
exit /b 1
