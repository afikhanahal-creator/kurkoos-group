#!/bin/bash
# AI LipSync Studio, macOS / Linux install. Needs Python 3.11+, Node 18+ and FFmpeg (brew install python node ffmpeg).
set -e
cd "$(dirname "$0")/.."
command -v ffmpeg >/dev/null || { echo "FFmpeg is missing: brew install ffmpeg"; exit 1; }
python3 -m venv .venv
.venv/bin/pip install -U pip
.venv/bin/pip install -r requirements.txt
.venv/bin/python models/fetch_models.py
(cd frontend && npm install && npm run build)
echo "Installed. Start with: install/run_macos.sh"
