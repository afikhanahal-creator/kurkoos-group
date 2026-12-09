---
name: hebrew-lipsync
description: High-accuracy Hebrew lip-sync for videos using Sync Labs (lipsync-2) API instead of Wav2Lip. Use when the user asks to sync lips, dub, or match Hebrew audio to a video.
---

# Hebrew lip sync with Sync Labs (lipsync-2)

Installed at the owner's request (2026-12-09). Sync Labs redraws the mouth for every phoneme of the Hebrew track,
sharper than Wav2Lip's 96 px. It sits beside `lip-sync` (`video/engine/lipsync/lipsync.py retime`), which only
re-times the generated frames: use this skill when mouth shapes per syllable matter; keep `retime` as the free,
local fallback and as the comparison.

## Prerequisites

1. An API key from https://sync.so/settings/api-keys. In the cloud environment, save it as a **network secret for
   `api.sync.so`, header `x-api-key`** (environment settings), so the proxy sends it and it never appears in chat or
   files. Locally, `export SYNC_API_KEY=...`. Never paste the key into the conversation.
2. Python 3 (standard library only) and ffmpeg.
3. Sending a video to Sync Labs uploads it to their servers: for a private family video, say so before the first run.
4. Cost is per second of output (models page, 2026-12-09): lipsync-2 about $0.04-0.05/s, lipsync-2-pro about
   $0.07-0.08/s. A 45 s reel's speaking shots (~30 s) cost roughly $1.5 (lipsync-2). Free plan: clips up to 15 s.

## Workflow

1. **Cut each speaking shot as its own clip**, exactly as it plays in the edit (same frames, same order, 25 or 30 fps,
   H.264 mp4, the face at least ~350 px tall), and the matching slice of the voice track (WAV, 48 kHz):
   ```bash
   ffmpeg -framerate 30 -i out/plates/ls_ecu1/%04d.jpg -c:v libx264 -crf 14 -pix_fmt yuv420p sync/ecu1.mp4
   ffmpeg -ss 16.30 -t 2.2 -i vo/vo.wav sync/ecu1.wav
   ```
   One shot per job: Sync Labs fails more often on clips with cuts. The character in the clip must already look like
   they are talking (mouth moving); lipsync-2 does not open lips that stay shut (sync-3 can).
2. **Run** (`--speaker x,y` when other faces are in frame, e.g. the waitress):
   ```bash
   python3 video/engine/lipsync/synclabs.py --video sync/ecu1.mp4 --audio sync/ecu1.wav --out sync/ecu1_synced.mp4
   ```
   `--model lipsync-2-pro` for close-ups where teeth and lips fill the frame; `--temperature` (0-1) for bigger or
   smaller mouth movement; `--sync-mode cut_off` keeps the clip's length.
3. **Back into the edit:** extract the synced clip to frames and point the shot at them (same frame count).
4. **Check** with `python3 video/engine/lipsync/lipsync.py score` on the synced shot and on the final mp4 (≥ 0.85),
   then watch it: teeth, lip colour and the stylised (Pixar) look must stay; reject a shot where the mouth turns
   photographic or smeared and keep the `retime` version for it.
5. **Report** per shot: synced with Sync Labs, kept on `retime`, or NO_OP (no face found).

## Notes

- The API takes human-like faces; animals and non-humanoid characters are not supported. Stylised 3D (Pixar)
  faces are not documented either way: test one shot first.
- Hebrew is not a special case: the model works from the audio, any language.
- Status values: PENDING, PROCESSING, COMPLETED, NO_OP (nothing synced, output = input), FAILED, REJECTED.
- The rest of the video rules hold: no white noise (`vo_noise.py check` = none), motion per `animation-12-principles`.
