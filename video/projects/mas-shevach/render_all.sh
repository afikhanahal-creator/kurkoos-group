#!/bin/bash
# render the film in 4 parallel chunks -> out/v1 (captions) or, with CLEAN=1, out/v1c (no word captions)
V=${CLEAN:+out/v1c}; V=${V:-out/v1}; mkdir -p $V
N=$(python3 -c "import json,math;print(math.ceil(json.load(open('timing.json'))['duration']*30))"); Q=$(( (N + 3) / 4 ))
for i in 0 1 2 3; do a=$((i*Q)); b=$(( (i+1)*Q < N ? (i+1)*Q : N )); node render.cjs --from $a --to $b --out $V/p$i.mp4 > $V/log$i.txt 2>&1 & done
wait; printf "file p0.mp4\nfile p1.mp4\nfile p2.mp4\nfile p3.mp4\n" > $V/list.txt; echo rendered $N frames into $V
