#!/usr/bin/env bash
# portrait.sh <film.mp4> <start> <seconds> <crop size> <x> <y> <name> : a living face for Face.jsx. Forward and back, so the loop has no jump. Written to public/academy-cast/
set -euo pipefail; out="$(git rev-parse --show-toplevel)/public/academy-cast"
ffmpeg -v error -y -ss "$2" -t "$3" -i "$1" -filter_complex "crop=$4:$4:$5:$6,scale=320:320:flags=lanczos,fps=24,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1,setpts=PTS*1.25" -r 24 -an -c:v libx264 -preset slow -crf 27 -pix_fmt yuv420p -movflags +faststart "$out/$7.mp4"
ffmpeg -v error -y -i "$out/$7.mp4" -frames:v 1 -c:v libwebp -quality 78 "$out/$7.webp"; ls -la "$out/$7".*
