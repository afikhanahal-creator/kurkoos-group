#!/bin/bash
# What the daily reel needs on a fresh cloud machine. Chromium and Playwright are already there.
command -v ffmpeg >/dev/null || { apt-get update -qq; apt-get install -y -qq ffmpeg; } >/dev/null 2>&1
python3 -c "import numpy, PIL" 2>/dev/null || pip install -q numpy pillow
[ "$1" = audio ] && { python3 -c "import faster_whisper" 2>/dev/null || pip install -q faster-whisper==1.2.1; }
ffmpeg -version | head -1 && python3 -c "import numpy, PIL; print('python ok')" && node -e "require('playwright'); console.log('playwright ok')"
