#!/bin/bash
# Re-time every speaking shot so Shlomi's mouth opens on the voice (video/engine/lipsync, `retime`: keeps every pixel).
#   one NAME CLIP FROM TO T0 T1 [extra retime args]
#   CLIP media/ai/CLIP.mp4 (24 fps), FROM-TO its scene in seconds (0.02 s off each cut),
#   T0-T1 the shot's place on the sped-up voice-over's clock (vo/vo_fast.wav; the cover lead is added in the mux)
LS=../../engine/lipsync/lipsync.py
one() {
  n=$1; c=$2; a=$3; b=$4; t0=$5; t1=$6; shift 6
  s=out/src/$n; mkdir -p $s; rm -f $s/*
  # v2 (owner, 2026-12-15: "המון תקיעות"): the source is motion-interpolated to 60 fps and retimed with --smooth,
  # so the picture never holds or jumps; the speed only ramps gently to bring the mouth onto the voice
  ffmpeg -v error -ss $a -to $b -i media/ai/$c.mp4 -vf "minterpolate=fps=60:mi_mode=mci:mc_mode=aobmc:vsbmc=1,scale=-2:1920:flags=lanczos,unsharp=5:5:0.4" -q:v 2 $s/%04d.jpg
  d=$(python3 -c "print(round($t1-$t0,3))")
  rm -rf out/plates/$n
  python3 $LS retime --frames $s --src-fps 60 --smooth --ramp .05 --jaw .04 --close .6 --audio vo/vo_fast.wav --start $t0 --dur $d --out out/plates/$n "$@" | tail -2 | sed "s/^/$n /"
  python3 $LS score --frames out/plates/$n --audio vo/vo_fast.wav --start $t0 | sed "s/^/$n /"
}
[ -n "$ONLY" ] && { grep "^one $ONLY " $0 | while read -r l; do eval "$l"; done; exit; }
# a1 (the binder held up, P1 0.12-2.60) is the cover only: his mouth stays shut there (sync 0.54)
one a2 part1 7.46  11.35 0.00  2.80
one a3 part1 11.40 15.06 2.80  5.50
one a4 part1 4.60  7.39  5.50  6.60
one b1 part2 0.05  4.02  6.60  10.05
one b2 part2 4.06  7.77  10.05 13.16
one b3 part2 7.81  11.31 13.16 16.75
one b4 part2 11.35 15.06 16.75 18.30
one c1 part3 0.05  3.85  18.30 22.90
one c2 part3 3.90  7.85  22.90 25.80
one c3 part3 7.90  11.06 25.80 29.40
one c4 part3 11.11 15.06 34.20 38.95
one d1 part4 0.05  3.00  29.40 32.10
one d2 part4 3.08  5.96  32.10 34.20
one d3 part4 6.04  9.33  38.95 42.40
one d4 part4 9.42  11.54 42.40 44.98
# d5 (44.98-) is not re-timed: "קבוצת קורקוס" is the closing voice-over (the brief), he stands smiling; cut.sh d5 part4 12.9 15.06 1.0
