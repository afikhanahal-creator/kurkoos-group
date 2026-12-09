#!/bin/bash
# stab.sh name src in out [cx]  -> out/plates/name at 25fps 1080x1920, camera locked to the first frame (vidstab tripod mode)
set -e
n=$1; s=$2; a=$3; b=$4; cx=${5:-0.5}
t=/tmp/claude-0/s/616139207370/scratchpad/stab_$n; mkdir -p $t; d=out/plates/$n; rm -rf $d; mkdir -p $d
ffmpeg -v error -y -ss $a -to $b -i $s -an -c:v libx264 -crf 12 -preset fast $t/seg.mp4
ffmpeg -v error -y -i $t/seg.mp4 -vf "vidstabdetect=shakiness=8:accuracy=15:tripod=1:result=$t/tr.trf" -f null -
ffmpeg -v error -y -i $t/seg.mp4 -vf "vidstabtransform=input=$t/tr.trf:tripod=1:optzoom=1:interpol=bicubic,fps=25,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:'max(0,min(iw-1080,iw*$cx-540))':'(ih-1920)/2',unsharp=5:5:0.5,eq=saturation=1.05" -q:v 2 $d/%04d.jpg
echo $n $(ls $d | wc -l)
