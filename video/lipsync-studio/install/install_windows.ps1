# AI LipSync Studio, Windows install. Needs Python 3.11+, Node 18+ and FFmpeg on PATH
# (winget install Python.Python.3.11 OpenJS.NodeJS.LTS Gyan.FFmpeg).
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) { throw "FFmpeg is missing: winget install Gyan.FFmpeg" }
python -m venv .venv
.\.venv\Scripts\python -m pip install -U pip
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python models\fetch_models.py
Push-Location frontend; npm install; npm run build; Pop-Location
Write-Host "Installed. Start with: install\run_windows.ps1"
