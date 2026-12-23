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
| A Pixar / AI **close-up or medium close-up** speaks, for delivery | `hebrew-lipsync` (Sync Labs sync-3, Creator plan, no watermark) |
| A small face (wide shot), a preview, or Sync Labs is unavailable | **MUSE LAB** (this page) |
| A character **screams** or the mouth must open very wide | `lip-sync` → `retime` with `--jaw`/`--close` |

**Owner's verdict, 2026-12-16 ("מס שבח"):** even with the timing exact (SyncNet offset 0), MuseTalk's mouth on Pixar
close-ups was rejected: "יש עיוותים וזה לא קרוב לתנועות השפתיים כמו במציאות". MuseTalk draws the face at 256 px, so
on a 1080×1920 close-up the lower face is visibly softer than the eyes and glasses, the teeth go irregular, and the
mouth reads half real, half Pixar. Use MUSE LAB where that cannot show (small faces) or to preview timing; tell the
owner this limit before choosing it for a close-up.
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
- Write a **shots file** (`shots.txt`) in the project: one line per speaking shot, `NAME T0 [BASE_DIR]`,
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

- **One shot at a time, and nothing heavy beside it.** MuseTalk needs ~7 GB of memory on the CPU; two runs at once
  were killed by the system (out of memory), and so was one run beside a render plus SyncNet. `run`/`batch` wait
  (up to an hour) while another MuseTalk runs or memory is short. Render and measure after the batch, or `nice` them
  and run one at a time.
- **Time:** about 4–5 minutes of work per second of shot on this 4-CPU container (a 50 s reel's 16 speaking shots ≈
  3.5 hours). Run it in the background and tell the owner the estimate up front.
- Per shot it: encodes the plate (crf 12), cuts the voice slice at 16 kHz mono **with one second of silence after it**
  (MuseTalk stops where its audio ends; without the pad the last frames came back missing), runs MuseTalk v15
  (batch 4, extra_margin 10, parsing_mode jaw), writes `out/plates_mt/NAME` with **exactly** the plate's frame count
  (a frame MuseTalk did not return keeps the base plate, never a held frame), then runs `fix`.
- **The voice slice starts 60 ms early** (`AUDIO_LEAD = 0.06` in muselab.py, `--audio-lead` to change it). Measured
  with SyncNet on all 15 speaking shots of "מס שבח": MuseTalk 1.5 draws the mouth 1–2 frames (median ~60 ms) ahead of
  the voice it is given. Fed 60 ms early, its mouth lands on the sound (in a test, similarity at offset 0 doubled:
  0.33 → 0.66 and 0.24 → 0.53). Check with `sync` that the best offset reads 0 or ±1 on new material.
- Paths are absolute before MuseTalk's `cd` (a relative path once wrote results into the wrong folder).
- Done shots are skipped, so the same command resumes after a stop. To redo one, delete `out/plates_mt/NAME`.

## 5. Fix and check every shot

`batch` does both; by hand:

```bash
python3 $M fix --base out/plates_base/c2 --mt out/plates_mt/c2
python3 $M qa  --base out/plates_base/c2 --mt out/plates_mt/c2 --audio vo/vo.wav --start 22.90
python3 $M sync --mt out/plates_mt/c2 --audio vo/vo.wav --start 22.90      # SyncNet alone (~45 s a shot)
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
- **SyncNet decides, not the open/close score.** `qa` (and `sync`, `syncscore.py`) run LatentSync's StableSyncNet,
  the audio-visual network MuseTalk 1.5 was trained against (`models/syncnet/latentsync_syncnet.pt`, 1.5 GB, fetched by
  the install). For each 16-frame window it compares the lower face with the voice at offsets −6..+6 frames (25 fps):
  - `sync`: similarity at offset 0. "מס שבח" after the 60 ms lead: about 0.5–0.65 on close-ups. Before: 0.17–0.59.
  - `best offset`: should be 0 (±1). +N means the mouth is N frames early, −N late.
  - `conf`: best minus the median over offsets; above ~0.3 the mouth is clearly tied to this voice. Under ~0.15 the
    measure is unreliable (small face: d5, a wide shot, read 0.13).
  For comparison on the same shot, the old methods (retime, swap) read sync 0.15, conf 0.11–0.13: the network sees
  that their mouths do not say the words, which is what the owner saw ("מביך").
  `lipsync.py score` (opening vs loudness) misleads here: MuseTalk scores 0.15–0.7 on it while correct, and the
  frame-picking retime scored 0.85+ while embarrassing. Do not gate on it.
- **Delivery gate for MUSE LAB:** `qa` clean (frames ok, lost-face none, jumps none, held 0), SyncNet best offset 0/±1
  with conf ≥ 0.3 on every face shot big enough to measure, and your own eye (section 7).
- **Look at it.** On the sheet and on the rendered video, check: the mouth closes on ב/מ/פ ("מכרתם", "פטור",
  "בכיס"), opens on the vowels, does not move in pauses, teeth are not smeared, no seam at the jaw, glasses and
  moustache intact, the Pixar look kept.

## 6. When a shot is still weak

Try in this order, one shot at a time, and compare with `sync` and on the sheet:

0. **Mouth early or late** (`sync` best offset not 0): rerun the shot with `--audio-lead` adjusted by the offset
   (+1 frame at 25 fps = +0.04 s). Do not use `shift` for delivery: moving an existing mouth by optical flow put the
   peak at 0 but halved the similarity (warp blur and the feathered seam); shifting whole frames keeps the quality but
   holds the first frames of the shot.

1. **Mouth too small or too lazy:** `bbox_shift` does nothing in MuseTalk 1.5 (its inference forces 0 for v15;
   tested on d2: +6 gave the same mouth and the same SyncNet, 0.653 vs 0.663). The mouth size comes from the source
   face: regenerate the shot with the character speaking more openly, or try `--extra-margin 20` (more chin in the
   crop; untested). Do not exaggerate the mouth after MuseTalk unless `sync` stays as high.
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
| 12-16 | SyncNet measure on all shots | MuseTalk's mouth ~60 ms early on every shot: voice slice now starts 60 ms early |
| 12-16 | `shift` (mouth moved by optical flow, no new run) | peak at 0 but similarity halved: only for previews |
| 12-16 | `bbox_shift` +6 to open the mouth wider | no effect in MuseTalk 1.5 (forced to 0 for v15) |
| 12-16 | MuseTalk rerun with the 60 ms lead (d2) | sync at 0: 0.33 → 0.66, best offset +2 → 0, conf 0.56 |
| 12-16 | MuseTalk on all 16 Pixar close-ups, timing exact | owner: distorted, not like real lips (256 px blur, teeth): Sync Labs for close-ups |
