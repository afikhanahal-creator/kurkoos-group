#!/bin/bash
cd "$(dirname "$0")/../backend"
PY=../.venv/bin/python; [ -x "$PY" ] || PY=python3
echo "AI LipSync Studio: http://localhost:8765"
exec "$PY" -m uvicorn app:app --port 8765
