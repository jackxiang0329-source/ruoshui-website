@echo off
setlocal
cd /d "%~dp0"
if not exist "rhmath-pdf-collector.py" (
  echo Missing rhmath-pdf-collector.py. Save both files to the same directory.
  pause
  exit /b 1
)
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -c "import sys, tkinter; assert sys.version_info[:2] >= (3,10)" >nul 2>nul
  if not errorlevel 1 (
    py -3 rhmath-pdf-collector.py
    if errorlevel 1 pause
    exit /b
  )
)
where python >nul 2>nul
if not errorlevel 1 (
  python -c "import sys, tkinter; assert sys.version_info[:2] >= (3,10)" >nul 2>nul
  if not errorlevel 1 (
    python rhmath-pdf-collector.py
    if errorlevel 1 pause
    exit /b
  )
)
echo Python 3.10 or newer with Tkinter is required.
echo https://www.python.org/downloads/
pause
exit /b 1
