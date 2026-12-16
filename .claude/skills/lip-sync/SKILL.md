---
name: lip-sync
description: סנכרון שפתיים בעריכה. גורם לפה של דמות (Pixar, אנימציית AI, או צילום) להיפתח ולהיסגר בדיוק עם הקריינות או ההקלטה, כשהקול הוקלט בנפרד מהווידאו (ElevenLabs, הקלטה של הלקוח). להפעיל על "ליפסינק", "lip sync", "leapstick", "השפתיים לא מתאימות לדיבור", "שהשפתיים יזוזו עם הקול", "סנכרון פה", וכל סרטון שבו דמות מדברת או צורחת על הקלטה שלא נוצרה איתה.
---

# Lip sync in the edit

> **Spoken lines: use `muse-lab` first** (MuseTalk 1.5, local, per-syllable mouths, no held frames; 2026-12-16).
> This page's `retime` stays the method for screams and very wide Pixar mouths. A plain `retime` holds frames: never
> deliver it without `retime --smooth` or a check that no frame is held.

Owner, 2026-12-09: "שהשפתיים של הדמויות יהיו זהות לדיבור". Every video where a character speaks on a voice that was
recorded apart from the picture (ElevenLabs, the client's recording, a Canva/H3 Max clip whose own audio we replace)
goes through this before delivery. Tool: `video/engine/lipsync/lipsync.py`. Models: `fetch_models.sh` (onnx, CPU, kept
outside the repo in `/home/user/models/lipsync`), plus `pip install onnxruntime opencv-python-headless librosa`.

## 1. Plan for it when the clips are generated

- Ask the generator for **more mouth variety than the line needs**: the character speaks, screams or chews with the
  mouth both wide open and fully closed inside each shot. A shot where the mouth never closes cannot be synced.
- Close-ups and medium close-ups with the face large; a face under ~150 px tall is not worth syncing.
- Keep the generated clip a bit longer than its place in the edit (15 s clips, 3 s shots): re-timing needs spare frames.

## 2. Default method: `retime` (keeps every pixel of the render)

The generated frames stay as they are. The tool measures how open the mouth is in each source frame (face box,
then 68 landmarks), measures the voice loudness for each frame of the edit, and chooses which source frame plays when.
The source never runs backwards, it moves 0 to 3 frames per output frame, and a price keeps it near natural speed.
The result: the mouth opens on every word or scream, closes in the pauses, and the face stays Pixar-sharp.

```bash
# the shot's source scene at its own frame rate, scaled as the edit uses it
ffmpeg -ss 3.06 -to 6.06 -i clip.mp4 -vf "scale=-2:1920:flags=lanczos" -q:v 2 out/src/ecu/%04d.jpg
# 2.2 s of edit starting where the recording is at 16.30 s → 30 fps frames for the shot
python3 video/engine/lipsync/lipsync.py retime --frames out/src/ecu --audio vo/vo.wav --start 16.30 --dur 2.2 --out out/plates/ls_ecu
python3 video/engine/lipsync/lipsync.py score  --frames out/plates/ls_ecu --audio vo/vo.wav --start 16.30
```

- `--start` is the recording's time at the shot's first frame (edit time minus any offset such as a cover lead-in).
- `--face 0.5,0.4` picks the face nearest that point (fractions of the frame) when there are several people.
- `--lead 1` (default) opens the mouth one frame before the sound, as animators do.
- `--jaw 0.09` drops the jaw with the voice (a wider Pixar mouth); `--close 0.9` lifts the lower lip when the voice
  dips (pauses, ב מ פ), so a mouth the source left open shuts between syllables. Use both on screamed or fast lines.
- A source range must not contain a cut or a fast camera push: the re-timed shot would jump. Find them by frame
  difference before choosing `-ss`/`-to`.
- One script per project lists every speaking shot (template: `video/engine/lipsync/shots_example.sh`): source range,
  edit range, face hint. Re-run it whenever a cut moves.
- Shots where nobody on screen speaks (exteriors, inserts, the narrator off screen) stay as they are.

## 3. Check: `score`, then the eye

`score` prints the correlation between mouth opening and voice loudness at the best lag (±4 frames).

| score | reads as |
| --- | --- |
| ≥ 0.85 | in sync, deliver |
| 0.6–0.85 | mostly in sync; look at it, try a longer source range or a different source scene |
| < 0.6 | not in sync: the source lacks closed (or open) mouths; regenerate that shot or cut away from the face |

Run `score` on the **final mp4** too (cut a segment with ffmpeg, video and audio from the same file) to catch an
offset added in the mix or the cover. Then watch it: a retimed shot must not stutter (long holds, a jump back in pose).
If it does, raise `--speed` (default .08) for smoother playback at the cost of sync.

Measured on the "המשביר לצרחן" reel (Pixar close-ups, screamed lines): plain speed −0.35 to 0.66, retimed 0.88–0.97;
on the delivered file 0.76–0.95 (v4); with `--close 0.9` (v5) 0.75–0.97, the continuous line "הזמנתי תה אנגלי" from
0.82 to 0.89. A line spoken in one breath on a source that only screams (an O-shaped mouth) stays near 0.75.

## 4. Second method: `run` (Wav2Lip redraws the mouth) — limited

`run` redraws the lower face with Wav2Lip GAN at 96 px and pastes it back inside a feathered mask around the mouth.
It makes new mouth shapes for every syllable, but on a large stylised face the 96 px mouth is visibly blurry and smeared
(tested 2026-12-09: rejected on Pixar close-ups). Use it only for small, realistic faces (a wide shot, a talking head
under ~250 px) and always compare against `retime`.

`lips --frames DIR --ai VIDEO --out DIR` pastes only the lips, teeth and tongue of an AI result (MuseTalk, LatentSync)
back on the original frames, keeping stubble and skin. Tested 2026-12-10 with MuseTalk 1.5 on the same Pixar scream:
rejected. MuseTalk draws a small, soft, realistic mouth that cannot fill a Pixar scream, and the patch shows.

**Licence:** Wav2Lip's weights are for research and non-commercial use. Never use `run` on a Kurkoos (commercial)
video. `retime` uses only the face detector and landmark models and keeps the generated frames.

## 5. Honest reporting

Say which shots were synced, their scores, and which were left (no face, too small, no closed mouth in the source).
Re-timing aligns opening and closing to the voice; it does not create mouth shapes for each vowel. Say so when the owner
expects per-syllable articulation, and offer to regenerate the shot with on-camera speech instead.
