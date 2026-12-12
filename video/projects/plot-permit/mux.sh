#!/bin/bash
# cover still (the reel's first frame and its thumbnail) -> 0.4 s dissolve into the film at 0.6 s; sound already carries that lead.
# Second pass stores the cover as the file's cover art, so WhatsApp and the phone gallery show it.
# CLEAN=1 builds the version without word captions from out/v1c.
set -e
V=${CLEAN:+out/v1c}; V=${V:-out/v1}; OUT=out/final/Kurkoos_Plot_Permit_v1${CLEAN:+_clean}.mp4
mkdir -p out/final
node render.cjs --stills -1 --outdir out/cover >/dev/null && cp out/cover/t-1.00.jpg out/final/Kurkoos_Plot_Permit_v1_cover.jpg
printf "file p0.mp4\nfile p390.mp4\nfile p780.mp4\nfile p1170.mp4\n" > $V/list.txt
ffmpeg -v error -y -f concat -safe 0 -i $V/list.txt -c copy $V/film.mp4
ffmpeg -v error -y -loop 1 -framerate 30 -t 1.0 -i out/cover/t-1.00.jpg -i $V/film.mp4 -i out/r/mix.wav -filter_complex "[0:v]fps=30,settb=1/30,format=yuv420p[c];[1:v]fps=30,settb=1/30,format=yuv420p[f];[c][f]xfade=transition=fade:duration=0.4:offset=0.6[v]" -map "[v]" -map 2:a -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest $V/withaudio.mp4
ffmpeg -v error -y -i $V/withaudio.mp4 -i out/final/Kurkoos_Plot_Permit_v1_cover.jpg -map 0 -map 1 -c copy -disposition:v:1 attached_pic -movflags +faststart $OUT
ffprobe -v error -show_entries stream=codec_type,width,height:stream_disposition=attached_pic:format=duration -of compact $OUT
