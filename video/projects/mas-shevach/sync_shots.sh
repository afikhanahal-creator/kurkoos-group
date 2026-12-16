#!/bin/bash
# v3: Sync Labs redraws the mouth of every speaking shot for the Hebrew voice (hebrew-lipsync skill).
# Body: the smooth plate (out/plates_smooth, never holds); voice: the shot's exact slice of vo/vo_fast.wav,
# so every word stays on its timestamp across the 50 s (the cover lead is added in the mux).
#   s NAME T0 [PLATE_DIR]     -> out/plates/NAME (same frame count), score printed
LS=../../engine/lipsync/lipsync.py; SL=../../engine/lipsync/synclabs.py; MODEL=${MODEL:-sync-3}
s() { n=$1; t0=$2; src=${3:-out/plates_smooth/$n}; o=out/sync/${n}_s3.mp4
  nf=$(ls $src | wc -l); d=$(python3 -c "print(round($nf/30,3))")
  ffmpeg -v error -y -framerate 30 -i $src/%04d.jpg -c:v libx264 -crf 14 -pix_fmt yuv420p out/sync/${n}_in.mp4
  ffmpeg -v error -y -ss $t0 -t $d -i vo/vo_fast.wav -ar 48000 -ac 1 out/sync/${n}_vo.wav
  SYNC_API_KEY=proxy-injected python3 $SL --video out/sync/${n}_in.mp4 --audio out/sync/${n}_vo.wav --out $o --model $MODEL --sync-mode cut_off 2>&1 | tail -1 | sed "s/^/$n /"
  [ -s $o ] || { echo "$n FAILED: keeps the current plate"; return; }
  rm -rf out/sync/${n}_f && mkdir -p out/sync/${n}_f && ffmpeg -v error -y -i $o -vf "fps=30,scale=-2:1920:flags=lanczos" -q:v 2 out/sync/${n}_f/%04d.jpg
  k=$(ls out/sync/${n}_f | wc -l); [ $k -lt $nf ] && for j in $(seq $((k+1)) $nf); do cp $src/$(printf "%04d" $j).jpg out/sync/${n}_f/$(printf "%04d" $j).jpg; done   # a missing tail keeps the base plate, never a held frame
  rm -rf out/plates/$n && mkdir -p out/plates/$n && ls out/sync/${n}_f | head -$nf | while read f; do cp out/sync/${n}_f/$f out/plates/$n/; done
  python3 $LS score --frames out/plates/$n --audio vo/vo_fast.wav --start $t0 | sed "s/^/$n /"; }
[ -n "$ONLY" ] && { grep "^s $ONLY " $0 | while read -r l; do eval "$l"; done; exit; }
s a2 0.00
s a3 2.80
s a4 5.50
s b1 6.60
s b2 10.05
s b3 13.16
s b4 16.75
s c1 18.30
s c2 22.90
s c3 25.80
s d1 29.40
s d2 32.10
s c4 34.20
s d3 38.95
s d4 42.40
s d5 44.98 out/plates_v1/d5
