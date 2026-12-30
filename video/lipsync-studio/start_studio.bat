@echo off
rem Kurkoos Lip Sync Studio: double click to start. The browser opens by itself. Close this window to stop.
title Kurkoos Lip Sync Studio
cd /d "%~dp0backend"
if not exist "..\.venv\Scripts\python.exe" (
  echo The studio is not installed yet. Run install\install_windows.ps1 first, see README.md.
  pause
  exit /b 1
)
start "" /min powershell -NoProfile -Command "for ($i = 0; $i -lt 90; $i++) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:8765/api/projects | Out-Null; Start-Process 'http://localhost:8765'; break } catch { Start-Sleep 1 } }"
"..\.venv\Scripts\python.exe" -m uvicorn app:app --port 8765
pause
