# AI LipSync Studio

A local tool that makes the mouth of a character in an **already rendered** cartoon video (MP4) follow a
separate voice recording (WAV/MP3), without regenerating the video. Everything runs on your machine: no paid
API, no cloud service.

**How it keeps the character.** Only the mouth area changes. Each frame gets a mouth shape (a *viseme*) cut
from the same video, aligned to the face in that frame, feathered at the edge and colour-matched. Every pixel
outside the mouth mask is left exactly as it was, and the quality report checks this frame by frame. Where
the mouth is hidden, too small or turned away, the original frame is kept and the reason is shown.

**What it does not promise.** The result depends on the video having frames where the character's mouth is
open, closed, wide and round. If the source never shows a shape, that shape borrows its nearest neighbour
(FV → SZ, for example). Face models are trained on human faces; on stylised (Pixar-like) faces they usually
work on frontal close-ups and often fail on small or profile faces. Nothing here guarantees perfect sync:
the report measures it on the actual output.

## Install

You need Python 3.11+, Node 18+ and FFmpeg.

| | |
| --- | --- |
| macOS / Linux | `install/install_macos.sh`, then `install/run_macos.sh` |
| Windows | `install\install_windows.ps1`, then `install\run_windows.ps1` |

On Windows, after the install, a double click on `start_studio.bat` starts the studio and opens the browser. The site admin
links to it from the tab "סנכרון שפתיים" (`src/pages/admin/LipSyncTab.jsx`), which works only on a computer where it is running.
The interface is in Hebrew, in the look of the office (`docs/admin/DESIGN.md`); the server answers in English and
`frontend/src/he.ts` translates it, so a new message of the server needs a line there.

Then open <http://localhost:8765>. The face models (about 100 MB) are downloaded once into `models/` by
`models/fetch_models.py`. The optional Hebrew transcript model (`ivrit-ai/whisper-large-v3-turbo-ct2`,
about 1.6 GB) is downloaded on first use into the Hugging Face cache; set `LIPSYNC_STUDIO_WHISPER` to use
another faster-whisper model (`small` is the fallback).

Development: `cd backend && python -m uvicorn app:app --reload --port 8765` and `cd frontend && npm run dev`
(Vite proxies `/api` to the backend).

## Workflow

1. **New project.** Upload the MP4 and the voice. The studio reads the video (fps, size, length), makes a
   light proxy for the preview, tracks the face on every frame and analyses the voice.
2. **Tracking.** The overlay shows the tracked mouth. If the face detector loses the character, draw a box
   around the mouth and press *Track this box*: optical flow follows that region instead.
3. **Mouth library.** For each of the ten shapes the studio proposes frames from the video where the mouth
   already has that shape. Cut one (or up to three variants), or upload a transparent PNG. Size, position and
   rotation can be adjusted per shape or for all. Save the set as a character profile to reuse it.
4. **Timeline.** The shapes come from the voice: silence → rest, dips in loudness → closed lips, hiss →
   S/Z, vowels by their formants. With a transcript, Hebrew letters add closures (ב, מ, פ), F/V (ו, פ),
   S/Z (ס, ש, צ, ז) and L (ל, ד, ת, נ). Every keyframe can be changed: click the timeline and press 1–0, or
   O to keep the original frame. Undo/redo with Ctrl+Z / Ctrl+Shift+Z.
5. **Preview and export.** Before/after/split view, frame by frame or played with the voice. Export writes an
   MP4 (H.264, original size and frame rate; the voice is copied untouched when it is AAC/MP3 and not
   shifted), a `.lsproj.json` project file with every setting and keyframe, and a quality report.

### The ten shapes

| Key | Shape | Hebrew sounds |
| --- | --- | --- |
| 1 REST | closed, relaxed | silence |
| 2 AA | wide open | א, ָ |
| 3 EE | stretched | י, ֵ, ִ |
| 4 OO | round | וֹ |
| 5 FV | teeth on lower lip | ו (not first), פ (not first) |
| 6 MBP | lips pressed | ב, מ, פ (first) |
| 7 L | tongue behind teeth | ל, ד, ת, ט, נ |
| 8 TH | tongue visible | (rare in Hebrew) |
| 9 SZ | narrow, teeth | ס, ש, צ, ז |
| 0 WQ | small round | וּ |

The letter map is editable (*Settings → phoneme map*). English phoneme recognisers are not used for Hebrew.

### Quality report

Before export the studio checks: pixels outside the mouth mask unchanged; every speaking frame edited (or the
reason it was kept); audio and video length match; no visible flicker (jumps in the mouth region larger than
in the original, ignoring shape changes); and the **measured sync**: the mouth opening re-detected on the
output, correlated with the loudness of the voice.

### Optional AI engine: MuseTalk 1.5

`install/install_musetalk.sh` (macOS/Linux) puts [MuseTalk](https://github.com/TMElyralab/MuseTalk) in
`models/musetalk` with its own Python 3.11 environment (PyTorch 2.1, MMLab) and about 4.5 GB of weights.
`MUSETALK_DIR` and `MUSETALK_PYTHON` point elsewhere if you installed it yourself. A CUDA GPU is fast; the
CPU works but takes about 3 minutes per second of video. On Windows follow the MuseTalk README and set
`MUSETALK_PYTHON`.

In *Engines → Run MuseTalk on this clip* the studio runs it on the project's video and voice, then checks
the result against the original: face still found, upper face not moved, frame outside the mouth
unchanged, and **fine detail of the lower face kept** (stubble, skin texture). The viseme result is not
touched; you choose. A video made by any other AI tool can be uploaded there for the same check.

Measured on a 3-second Pixar-style close-up (bearded character, Hebrew shouting):

| | measured sync | lower-face detail kept | verdict |
| --- | --- | --- | --- |
| original | 0.07 | 100% | |
| MuseTalk 1.5 (CPU, 9 min) | 0.56 | 10% | stubble and texture gone, softer face |
| viseme compositing | 0.63 | 62% | character kept |

MuseTalk is trained on real faces; on stylised characters it redraws the lower face in its own, smoother
style. Wav2Lip is not included (its licence forbids commercial use).

## Layout

```
backend/   FastAPI app (app.py) and core/: media, track, audio, hebrew, visemes, assets, composite, qa, engines
frontend/  React + TypeScript editor (Vite)
models/    face model weights (downloaded, not in git)
assets/    saved character profiles
projects/  working files of each project
outputs/   exported videos, project files and reports
install/   install and run scripts
```

Tests (no model weights needed): `python backend/tests/test_core.py`.

## Licences

| Component | Licence |
| --- | --- |
| FastAPI, Uvicorn, python-multipart | MIT / BSD-3 / Apache-2.0 |
| NumPy, OpenCV, librosa, soundfile | BSD-3 / Apache-2.0 / ISC / BSD-3 |
| ONNX Runtime | MIT |
| faster-whisper | MIT |
| ivrit-ai Whisper turbo model | Apache-2.0 (check the model card) |
| yoloface_8n.onnx (YOLOv8 face) | AGPL-3.0: fine for local use; check before distributing |
| 2dfan4.onnx (face-alignment, FAN) | BSD-3 |
| React, Vite, TypeScript | MIT / MIT / Apache-2.0 |
| FFmpeg | LGPL/GPL, installed separately |
| MuseTalk (optional, installed separately) | MIT code; weights: sd-vae-ft-mse (MIT), whisper-tiny (MIT), DWPose (Apache-2.0), face-parsing BiSeNet (MIT) |
