#!/bin/bash
# try retime variants for one shot: lsvar.sh NAME CLIP FROM TO T0 T1  -> scores of each variant (plates in out/var/NAME_k)
LS=../../engine/lipsync/lipsync.py; n=$1; s=out/src/$n; d=$(python3 -c "print(round($6-$5,3))")
k=0
for v in "--speed 0.04" "--open 0.6" "--close 0.9 --jaw 0.04" "--speed 0.04 --open 0.6 --close 0.9"; do
  k=$((k+1)); o=out/var/${n}_$k; rm -rf $o
  python3 $LS retime --frames $s --src-fps 24 --audio vo/vo_fast.wav --start $5 --dur $d --out $o $v >/dev/null 2>&1
  echo "$n $k [$v] $(python3 $LS score --frames $o --audio vo/vo_fast.wav --start $5 2>/dev/null)"
done
