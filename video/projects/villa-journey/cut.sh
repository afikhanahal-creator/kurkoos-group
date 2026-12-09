#!/bin/bash
# cut.sh name src in out slow [cx]  -> out/plates/name/%04d.jpg at 25fps, 1080x1920 (horizontal sources are cropped to 9:16 around cx)
d=out/plates/$1; rm -rf $d; mkdir -p $d
cx=${6:-0.5}
ffmpeg -v error -y -ss $3 -to $4 -i $2 -vf "setpts=$5*PTS,minterpolate=fps=25:mi_mode=mci:mc_mode=aobmc:vsbmc=1,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:'max(0,min(iw-1080,iw*$cx-540))':'(ih-1920)/2',unsharp=5:5:0.5,eq=saturation=1.05" -q:v 2 $d/%04d.jpg
echo $1 $(ls $d | wc -l)
