@echo off
setlocal
rem Start the local dashboard from its installation directory.
title Pirates' Quartermaster
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" ledger.py --open
  goto done
)
py -3 -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1
if not errorlevel 1 (
  py -3 ledger.py --open
  goto done
)
python -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1
if not errorlevel 1 (
  python ledger.py --open
  goto done
)
set "runtime=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if exist "%runtime%" (
  "%runtime%" ledger.py --open
  goto done
)
echo Install Python 3.10 or newer to run Quartermaster.
pause
exit /b 1
:done
if errorlevel 1 pause
