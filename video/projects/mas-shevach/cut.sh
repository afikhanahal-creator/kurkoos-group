#!/bin/bash
# cut.sh name src in out slow  -> out/plates/name/%04d.jpg at 30fps, 1920 tall
d=out/plates/$1; rm -rf $d; mkdir -p $d
ffmpeg -v error -y -ss $3 -to $4 -i media/ai/$2.mp4 -vf "setpts=$5*PTS,minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:vsbmc=1,scale=-2:1920:flags=lanczos,unsharp=5:5:0.45" -q:v 2 $d/%04d.jpg
echo $1 $(ls $d | wc -l)
