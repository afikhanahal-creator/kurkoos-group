#!/bin/bash
# v3 local lip sync: MuseTalk 1.5 (open source, MIT, installed in video/lipsync-studio/models/musetalk) redraws the
# mouth from the Hebrew voice, syllable by syllable, on the smooth plate (no held frames). CPU: ~5 min per second.
#   m NAME T0 [PLATE_DIR]   -> out/plates_mt/NAME (same frame count as the plate)
# The voice slice gets 1 s of silence after it so MuseTalk covers every frame (it stops at the end of the audio).
# MuseTalk's scripts/inference.py is patched (inference.py.orig is the original): a frame without a face keeps
# the original picture instead of ending the output there, and frames and latents stay aligned.
# One shot at a time: MuseTalk takes ~7 GB of memory on the CPU (two at once ran out of memory).
m() { n=$1; t0=$2; src=${3:-out/plates_smooth/$n}; w=out/musetalk/$n
  [ -d out/plates_mt/$n ] && { echo "$n already done"; return; }
  rm -rf $w && mkdir -p $w
  nf=$(ls $src | wc -l); d=$(python3 -c "print(round($nf/30,3))")
  ffmpeg -v error -y -framerate 30 -i $src/%04d.jpg -c:v libx264 -crf 12 -pix_fmt yuv420p $w/in.mp4
  ffmpeg -v error -y -ss $t0 -t $d -i vo/vo_fast.wav -af "apad=pad_dur=1" -ar 16000 -ac 1 $w/vo.wav
  W=$(cd $w && pwd)   # absolute, taken before the cd below
  ( cd ../../lipsync-studio/backend && python3 -c "
import sys; sys.path.insert(0,'.')
from core import engines
print('OUT', engines.run_musetalk('$W/in.mp4', '$W/vo.wav', '$W', 30))" ) > $w/log.txt 2>&1
  o=$(grep '^OUT' $w/log.txt | cut -d' ' -f2)
  [ -s "$o" ] || { echo "$n FAILED (see $w/log.txt)"; return; }
  mkdir -p $w/f && ffmpeg -v error -y -i $o -vf fps=30 -q:v 2 $w/f/%04d.jpg
  k=$(ls $w/f | wc -l); mkdir -p out/plates_mt/$n.tmp
  # a frame MuseTalk did not return keeps the v2 plate (smooth body, swapped mouth), never a held frame
  for j in $(seq 1 $nf); do f=$(printf %04d $j); if [ $j -le $k ]; then cp $w/f/$f.jpg out/plates_mt/$n.tmp/$f.jpg; else cp out/plates_swap/$n/$f.jpg out/plates_mt/$n.tmp/$f.jpg; fi; done
  mv out/plates_mt/$n.tmp out/plates_mt/$n
  echo "$n done: $k MuseTalk frames for $nf plate frames"; }
[ -n "$ONLY" ] && { grep "^m $ONLY " $0 | while read -r l; do eval "$l"; done; exit; }
m a3 2.80
m a2 0.00
m d4 42.40
m c1 18.30
m c3 25.80
m c4 34.20
m b2 10.05
m b1 6.60
m b3 13.16
m c2 22.90
m d1 29.40
m d2 32.10
m d3 38.95
m a4 5.50
m b4 16.75
m d5 44.98 out/plates_v1/d5
