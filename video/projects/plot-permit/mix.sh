#!/bin/bash
# bed (each clip's own sound) ducked hard under the voice; music ducked under every line (the brief); the tonal effects
# ducked lightly, so they hit full in the gaps and step back under a word. The compressors listen to the voice raised by
# 16 dB, so a normal line really pushes them. bed and sfx carry the cover's 0.6 s lead already; voice and music get it here.
T=51.6
F="[2:a]aformat=channel_layouts=stereo,adelay=600|600,apad=whole_dur=$T,asplit=2[v][k];[k]volume=6,asplit=3[sc][sc2][sc3];[3:a]aformat=channel_layouts=stereo,adelay=600|600,apad=whole_dur=$T[mu];[0:a][sc]sidechaincompress=threshold=0.03:ratio=8:attack=10:release=350:makeup=1[bd];[mu][sc2]sidechaincompress=threshold=0.03:ratio=4:attack=10:release=450:makeup=1[md];[1:a][sc3]sidechaincompress=threshold=0.05:ratio=3:attack=5:release=250:makeup=1[fx]"
ffmpeg -v error -y -i out/r/bed.wav -i out/r/sfx.wav -i vo/vo_fast.wav -i out/r/music.wav -filter_complex "$F;[bd][fx][md][v]amix=inputs=4:weights='${1:-.45} ${2:-.55} ${3:-.8} 1':normalize=0,alimiter=limit=0.89:level=false[o]" -map "[o]" -ar 48000 -t $T out/r/mix_raw.wav
# two-pass loudness to -14 LUFS
J=$(ffmpeg -hide_banner -i out/r/mix_raw.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
g(){ echo "$J" | python3 -c "import json,sys;print(json.load(sys.stdin)['$1'])"; }
ffmpeg -v error -y -i out/r/mix_raw.wav -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true" -ar 48000 out/r/mix.wav
# the same mix without the voice, to measure how far the voice stands above everything else
ffmpeg -v error -y -i out/r/bed.wav -i out/r/sfx.wav -i vo/vo_fast.wav -i out/r/music.wav -filter_complex "$F;[bd][fx][md]amix=inputs=3:weights='${1:-.45} ${2:-.55} ${3:-.8}':normalize=0[o];[v]anullsink" -map "[o]" -ar 48000 -t $T out/r/novo.wav
