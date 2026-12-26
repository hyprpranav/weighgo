@echo off
title WEIGHGO - Python Local Serial Bridge
echo ======================================================
echo   WEIGHGO - Smart Weighbridge Local Serial Bridge
echo   Listening on http://127.0.0.1:8765
echo ======================================================
echo.
if not exist ".venv\Scripts\python.exe" (
  echo Creating virtual environment in .venv ...
  python -m venv .venv
  if errorlevel 1 (
    echo ERROR: Python 3 not found on PATH. Install Python 3.10+ from python.org
    pause
    exit /b 1
  )
)
call .venv\Scripts\activate.bat
pip install -q -r requirements.txt
python bridge.py --host 127.0.0.1 --port 8765
pause
