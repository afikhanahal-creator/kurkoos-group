#!/bin/bash
# Template: re-time every speaking shot of a project so the mouth opens on the voice. Copy into the project, run from it.
#   one NAME CLIP FROM TO T0 T1 [FACE]
#   CLIP media/ai/CLIP.mp4, FROM-TO its scene in seconds (keep 0.02 s off each cut),
#   T0-T1 the shot's place on the recording's clock, FACE optional x,y hint (fractions of the frame)
LS=../../engine/lipsync/lipsync.py
one() {
  s=out/src/$1; mkdir -p $s; rm -f $s/*
  ffmpeg -v error -ss $3 -to $4 -i media/ai/$2.mp4 -vf "scale=-2:1920:flags=lanczos,unsharp=5:5:0.4" -q:v 2 $s/%04d.jpg
  d=$(python3 -c "print(round($6-$5,3))")
  python3 $LS retime --frames $s --audio vo/vo.wav --start $5 --dur $d --out out/plates/ls_$1 ${7:+--face $7} | tail -1 | sed "s/^/$1 /"
  python3 $LS score --frames out/plates/ls_$1 --audio vo/vo.wav --start $5 ${7:+--face $7} | sed "s/^/$1 /"
}
# one ecu p2 3.06 6.06 16.30 18.50
# one tea p3 0.02 3.06 25.70 29.30 0.5,0.4
