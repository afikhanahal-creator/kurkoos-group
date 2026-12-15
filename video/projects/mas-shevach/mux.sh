#!/bin/bash
# cover still (the reel's first frame and its thumbnail) -> 0.4 s dissolve into the film at 0.6 s; sound already carries that lead.
# The cover is the first frame (WhatsApp and the gallery show it); no attached picture stream, H.264 High@4.0 and
# a capped bitrate so phones and WhatsApp take the file as it is.
# CLEAN=1 builds the version without word captions from out/v1c.
set -e
V=${CLEAN:+out/v1c}; V=${V:-out/v1}; OUT=out/final/Kurkoos_Mas_Shevach_v1${CLEAN:+_clean}.mp4
mkdir -p out/final
node render.cjs --stills -1 --outdir out/cover >/dev/null && cp out/cover/t-1.00.jpg out/final/Kurkoos_Mas_Shevach_v1_cover.jpg
# the chunk list is written by render_all.sh
ffmpeg -v error -y -f concat -safe 0 -i $V/list.txt -c copy $V/film.mp4
ffmpeg -v error -y -loop 1 -framerate 30 -t 1.0 -i out/cover/t-1.00.jpg -i $V/film.mp4 -i out/r/mix.wav -filter_complex "[0:v]fps=30,settb=1/30,format=yuv420p[c];[1:v]fps=30,settb=1/30,format=yuv420p[f];[c][f]xfade=transition=fade:duration=0.4:offset=0.6[v]" -map "[v]" -map 2:a -c:v libx264 -preset slow -crf 19 -maxrate 9M -bufsize 18M -profile:v high -level 4.0 -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart $OUT
ffprobe -v error -show_entries stream=codec_type,codec_name,profile,level,width,height:format=duration:format=size -of compact $OUT
