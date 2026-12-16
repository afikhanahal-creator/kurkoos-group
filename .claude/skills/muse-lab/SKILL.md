---
name: muse-lab
description: MUSE LAB — סנכרון שפתיים מקומי וחינמי עם MuseTalk 1.5 לדמויות Pixar וקליפים של AI, עם כל התיקונים שנלמדו על הרילים של קבוצת קורקוס (בלי תקיעות, בלי גליצים, בלי פריימים קפואים). MuseTalk מצייר מחדש את הפה לפי ההקלטה, הברה אחרי הברה. להפעיל על "MUSE LAB", "מיוז לאב", "MuseTalk", "תשפר את הליפסינק", "השפתיים לא בכיוון", "השפתיים לא מתאימות לעברית", "קריאת שפתיים", "גליצים בפה", "הפה לא זז עם הדיבור", וכל סרטון שבו דמות מדברת על קריינות שהוקלטה בנפרד (ElevenLabs, הקלטה של הלקוח) ואין בו ליפסינק מדויק.
---

# MUSE LAB: local Hebrew lip sync with MuseTalk 1.5

Built at the owner's request on 2026-12-16, after the "מס שבח" reel ("הסרטון מביך כי הקריאות שפתיים בכלל לא בכיוון",
then "יש עוד קצת גליצים"). Every rule below comes from a failure we hit and fixed on that reel and the earlier ones.

**What it does:** MuseTalk 1.5 (open source, MIT code, runs on our CPU, no upload, no cost) redraws the lower face of
every frame from the voice itself: it closes on ב/מ/פ, opens on the vowels, and follows each syllable. The rest of the
frame (eyes, glasses, hair, office, hands) keeps the original pixels.

**What it does not do:** its mouth is softer and smaller than a Pixar mouth. It is right for **spoken lines** on a
medium close-up. It cannot fill a wide Pixar **scream** (tested on "המשביר לצרחן": rejected, use `lip-sync` retime
there). When the owner needs studio-grade articulation, Sync Labs sync-3 (`hebrew-lipsync`, paid plan) is still the
most accurate option.

Tool: `video/engine/lipsync/muselab.py` (`--help` lists everything). Rules on this page win over habits from the
`lip-sync` skill.

## 0. Pick the method

| The shot | Use |
| --- | --- |
| A character **speaks** (narration, dialogue) on a recording made apart from the picture | **MUSE LAB** (this page) |
| A character **screams** or the mouth must open very wide | `lip-sync` → `retime` with `--jaw`/`--close` |
| The owner pays for top accuracy, or MUSE LAB still looks off after section 6 | `hebrew-lipsync` (Sync Labs sync-3, Creator plan, no watermark) |
| Nobody on screen speaks (exterior, insert, end card, narrator off screen) | nothing: leave the shot |

Never use Wav2Lip (`lipsync.py run`) on a Kurkoos video: research-only licence, and 96 px looks smeared.

## 1. Install and check

```bash
python3 video/engine/lipsync/muselab.py doctor        # every line must say ok
bash video/lipsync-studio/install/install_musetalk.sh   # only if doctor says MISSING (≈4.5 GB of weights, uv, ffmpeg)
```

The install puts MuseTalk in `video/lipsync-studio/models/musetalk` (git-ignored) with its own Python 3.11
environment, and applies **our patch** to `scripts/inference.py` (`install/musetalk_inference.patch`). Without it,
MuseTalk ends its output at the first frame where it loses the face, so the rest of the shot silently keeps the old
mouth. `doctor` checks that the patch is in.

## 2. Plan the shots (before any generation)

- **Face size:** medium close-up or closer, the face at least ~350 px tall in the 1080×1920 frame. A profile or a
  face turned more than ~45° is not worth syncing.
- **One shot = one continuous scene.** Never let a cut, a whip or a fast camera push fall inside a shot's source
  range: MuseTalk loses the face and the plate jumps. Find cuts by frame difference before choosing FROM/TO.
- **Ask the generator for a character who is talking** (mouth moving, calm) rather than a closed-mouth pose: MuseTalk
  replaces the mouth but keeps the jaw and cheeks of the source.
- **Hands, binders and props must not cover the mouth** during speech (a card over the mouth on "מס שבח" had to move).
- Write a **shots file** (`shots.txt`) in the project: one line per speaking shot, `NAME T0 [BASE_DIR] [bbox_shift]`,
  where T0 is the **recording's** time at the shot's first frame (edit time minus any cover lead-in, e.g. 0.6 s).

## 3. Base plates: smooth, never held

Each speaking shot first gets a base plate at 30 fps with **no held frame and no jump**:

```bash
M=video/engine/lipsync/muselab.py
python3 $M plate --clip media/ai/part1.mp4 --from 7.46 --to 11.35 --audio vo/vo.wav --start 0.00 --dur 2.80 --out out/plates_base/a2
```

It motion-interpolates the scene to 60 fps and fits it into the shot's length with `lipsync.py retime --smooth`
(speed ramps gently; the source never stops or goes back). FROM-TO may be 0.5–1.5 s longer than DUR; the extra gives
the retime room.

**Why:** the plain `retime` (frame picking) held 60–84 % of the frames on "מס שבח": the owner saw "המון תקיעות".
Never deliver a plate with holds. `qa` reports held frames.

## 4. Run MuseTalk

```bash
nohup python3 $M batch --shots shots.txt --audio vo/vo.wav --root out > out/muselab.log 2>&1 &
```

- **One shot at a time.** MuseTalk needs ~7 GB of memory on the CPU; two runs at once were killed by the system
  (out of memory). `run`/`batch` refuse to start a second copy.
- **Time:** about 4–5 minutes of work per second of shot on this 4-CPU container (a 50 s reel's 16 speaking shots ≈
  3.5 hours). Run it in the background and tell the owner the estimate up front.
- Per shot it: encodes the plate (crf 12), cuts the voice slice at 16 kHz mono **with one second of silence after it**
  (MuseTalk stops where its audio ends; without the pad the last frames came back missing), runs MuseTalk v15
  (batch 4, extra_margin 10, parsing_mode jaw), writes `out/plates_mt/NAME` with **exactly** the plate's frame count
  (a frame MuseTalk did not return keeps the base plate, never a held frame), then runs `fix`.
- Paths are absolute before MuseTalk's `cd` (a relative path once wrote results into the wrong folder).
- Done shots are skipped, so the same command resumes after a stop. To redo one, delete `out/plates_mt/NAME`.

## 5. Fix and check every shot

`batch` does both; by hand:

```bash
python3 $M fix --base out/plates_base/c2 --mt out/plates_mt/c2
python3 $M qa  --base out/plates_base/c2 --mt out/plates_mt/c2 --audio vo/vo.wav --start 22.90
python3 $M sheet --dirs out/plates_mt/a2 out/plates_mt/c2 --out /tmp/sheet.jpg --at .1,.3,.5,.7,.9
```

- **Lost-face frames ("גליצים").** Where MuseTalk loses the face for a frame, that frame keeps the old mouth: a
  one-frame flash of a different mouth (c2 on "מס שבח": frames 16, 58, 76, 78). `fix` finds them (the edit inside the
  mouth region drops under a quarter of the shot's median) and rebuilds each from the nearest good MuseTalk frames on
  both sides: those frames are moved onto this frame's head position by optical flow between the base frames, then
  laid into the base frame around the mouth (a plain blend left double glasses where the head moved, a3 frames 73–75).
  The originals stay in `out/plates_mt_raw/`, and `fix` reads them, so running it twice is safe.
- **`qa` must say:** frames ok, lost-face none, jumps none, held 0. A jump is the mouth changing much more than the
  body between two frames.
- **The open/close score is only a rough number for MuseTalk.** `lipsync.py score` correlates mouth opening with
  loudness. MuseTalk shapes each syllable rather than opening wider on loud sound, so a correct shot scores about
  0.15–0.7 ("מס שבח": 11 shots, 0.15–0.68). The frame-picking retime scored 0.85+ on the same reel and the owner called it embarrassing. Report the
  number, but **the delivery gate for MUSE LAB is a clean `qa` plus your own eye** (section 7), not ≥ 0.85.
- **Look at it.** On the sheet and on the rendered video, check: the mouth closes on ב/מ/פ ("מכרתם", "פטור",
  "בכיס"), opens on the vowels, does not move in pauses, teeth are not smeared, no seam at the jaw, glasses and
  moustache intact, the Pixar look kept.

## 6. When a shot is still weak

Try in this order, one shot at a time, and compare on the sheet:

1. **Mouth too small or too lazy:** `bbox_shift` +4 to +8 on that shot's line in `shots.txt` (positive opens wider,
   negative narrower), then rerun that shot.
2. **Face lost on many frames** (fix rebuilt more than a few): the face is too small, too turned, or covered; pick a
   different source range or regenerate the shot as a medium close-up facing the camera.
3. **Seam or colour edge under the chin:** `--extra-margin 20`, or `--parsing-mode raw` (not tested yet: compare).
4. **Still not convincing:** offer Sync Labs sync-3 for that shot (`hebrew-lipsync`), with its cost, or cut away from
   the face on that line (insert, wider shot, graphic).

## 7. Into the edit and delivery

1. Copy each `out/plates_mt/NAME` over the shot's plate in the render (`out/plates/NAME`), check every frame count
   against the project's `frames.json`, render, and mux.
2. Check the final mp4: `vo_noise.py check` says "none" (house rule), loudness −14 LUFS, no frozen run except the
   cover and the end card (frame-difference scan), and watch it at full speed, sound on.
3. Transitions: a whip must slide the outgoing shot out with the incoming one (an empty strip read as a stutter).
   The renderer's time → plate-frame mapping needs an epsilon: `Math.floor((t - t0) * 30 + 1e-4)`. Without it,
   floating-point error repeated one frame and skipped the next 106 times in a 50 s reel (a constant micro-stutter,
   and the mouth one frame off), although every plate was clean. Count it on the final mp4 with a frame-difference
   scan (a small difference followed by a large one).
4. Deliver the full file plus a light copy for WhatsApp and phones, and the cover:
   ```bash
   python3 $M light --in out/final/X.mp4 --out out/final/X_light.mp4
   ```
   (720p, Main 3.1, no B-frames, a key frame every second, faststart: the 1080p file stuttered on the owner's phone.)

## 8. Honest report to the owner (in Hebrew)

Say per shot: synced with MUSE LAB, lost-face frames rebuilt (how many), the open/close number with the caveat above,
and any shot left as it was (no face, scream, covered mouth). Say plainly that MuseTalk's mouth is softer than a Pixar
mouth and follows syllables. Do not call the sync "perfect" unless you watched it, and offer Sync Labs sync-3 as the
step up when the owner wants more.

## Lessons log (what failed, so it is not tried again)

| Date | Tried | Result |
| --- | --- | --- |
| 12-09 | Wav2Lip GAN redraw (`lipsync.py run`) | 96 px mouth, blurry on Pixar faces; non-commercial licence |
| 12-10 | MuseTalk lips pasted on a Pixar scream (`lipsync.py lips`) | too small for a scream: rejected |
| 12-15 | Frame-picking `retime` | in sync by score (0.85+) but 60–84 % held frames: "תקיעות" |
| 12-15 | `retime --smooth` alone | no holds, but the source mouth rarely matches Hebrew |
| 12-15 | `swap` (old mouth laid on the smooth body) | "מביך": mouth shapes not Hebrew |
| 12-15 | Viseme compositing (LipSync Studio) | score 0.32, closed jagged mouth on Pixar: not used |
| 12-16 | MuseTalk 1.5 on smooth plates + patch + pad + fix | follows syllables, no holds, no flashes: **the method** |
| 12-16 | Renderer `floor((t - t0) * 30)` without an epsilon | 106 repeated/skipped frames on the final: fixed with `+ 1e-4` |
