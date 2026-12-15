#!/bin/bash
# v2 (owner, 2026-12-15: "המון תקיעות"): smooth body + synced mouth.
#   out/plates_smooth/NAME  the smooth retime (lipsync_shots.sh: never holds or jumps)
#   out/plates_v1/NAME      the frame-picking retime of v1 (mouth on the voice, body stutters)
#   -> out/plates/NAME      the smooth plate with the v1 mouth laid in (lipsync.py swap)
LS=../../engine/lipsync/lipsync.py
sw() { n=$1; t0=$2; rm -rf out/plates/$n
  python3 $LS swap --frames out/plates_smooth/$n --ai out/plates_v1/$n --grow .35 --out out/plates/$n | sed "s/^/$n /"
  python3 $LS score --frames out/plates/$n --audio vo/vo_fast.wav --start $t0 | sed "s/^/$n /"; }
[ -n "$ONLY" ] && { grep "^sw $ONLY " $0 | while read -r l; do eval "$l"; done; exit; }
sw a2 0.00
sw a3 2.80
sw b1 6.60
sw b2 10.05
sw b3 13.16
sw c1 18.30
sw c2 22.90
sw c3 25.80
sw c4 34.20
sw d1 29.40
sw d2 32.10
sw d3 38.95
sw d4 42.40
# a4 (0.94) and b4 (0.89) keep the smooth plate as it is
