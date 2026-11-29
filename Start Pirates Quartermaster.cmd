@echo off
setlocal
title Pirates' Quartermaster
cd /d "%~dp0"
set "ledgerPython=%~dp0.venv\Scripts\python.exe"
if exist "%ledgerPython%" goto ready
if /i "%~1"=="--save-only" (
  python -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1
  if not errorlevel 1 (
    set "ledgerPython=python"
    goto ready
  )
)
python -c "from PIL import ImageGrab" >nul 2>&1
if not errorlevel 1 (
  set "ledgerPython=python"
  goto ready
)
set "ledgerPython=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if not exist "%ledgerPython%" (
  echo Install Python and Pillow as described in README.md.
  pause
  exit /b 1
)
:ready
if /i not "%~1"=="--save-only" if not exist "%~dp0ScreenReader.exe" (
  call build.cmd
  if errorlevel 1 exit /b 1
)
"%ledgerPython%" "%~dp0ledger.py" --open %*
if errorlevel 1 pause
