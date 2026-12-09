#!/bin/bash
# plate.sh name src in out [cx]  -> out/plates/name: 25fps 1080x1920, no frame interpolation (no warping or flicker)
set -e
n=$1; s=$2; a=$3; b=$4; cx=${5:-0.5}; d=out/plates/$n; rm -rf $d; mkdir -p $d
ffmpeg -v error -y -ss $a -to $b -i $s -an -vf "fps=25,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:'max(0,min(iw-1080,iw*$cx-540))':'(ih-1920)/2',hqdn3d=1.5:1.5:4:4" -q:v 2 $d/%04d.jpg
echo $n $(ls $d | wc -l)
