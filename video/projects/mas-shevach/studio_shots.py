#!/usr/bin/env python3
"""v3 local lip sync (owner, 2026-12-16, while Sync Labs waits for a paid plan): AI LipSync Studio's viseme
compositing on each speaking shot. Body: the smooth plate (never holds). Mouth: for every frame a mouth shape
(closed, wide, round, stretched, ב/מ/פ closure, ס/ש/צ hiss, ל/ד/ת/נ tongue) cut from the shot itself, chosen
from the sound and from the Hebrew letters of the script (vo/words_fast.json, exact timings), aligned to the face,
feathered and colour-matched. Pixels outside the mouth are untouched.
  python3 studio_shots.py NAME T0 [PLATE_DIR]   -> out/plates/NAME (same frame count) + out/studio/NAME.json
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'lipsync-studio' / 'backend'))
from core.project import Project            # noqa: E402

class J:
    def step(self, msg, p=None): pass

n, t0 = sys.argv[1], float(sys.argv[2]); src = Path(sys.argv[3] if len(sys.argv) > 3 else HERE / 'out/plates_smooth' / n)
work = HERE / 'out/studio'; work.mkdir(parents=True, exist_ok=True)
nf = len(list(src.glob('*.jpg'))); dur = nf / 30
vid, aud = work / f'{n}_in.mp4', work / f'{n}_vo.wav'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '30', '-i', str(src / '%04d.jpg'), '-c:v', 'libx264', '-crf', '12',
                '-pix_fmt', 'yuv420p', str(vid)], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t0}', '-t', f'{dur:.3f}', '-i', str(HERE / 'vo/vo_fast.wav'),
                '-ar', '48000', '-ac', '1', str(aud)], check=True)
p = Project.create(f'mas-shevach-{n}', vid.name, lambda d: shutil.copy(vid, d), aud.name, lambda d: shutil.copy(aud, d))
p.data['settings'].update({'lead_frames': 1, 'min_hold_frames': 2, 'transition_frames': 1}); p.save()
info = p.analyze(J())
words = [{'w': w['w'], 's': round(w['s'] - t0, 3), 'e': round(w['e'] - t0, 3)}
         for w in json.load(open(HERE / 'vo/words_fast.json')) if w['e'] > t0 and w['s'] < t0 + dur]
p.data['transcript'] = {'model': 'script (vo/words_fast.json)', 'words': words}; p.save()
p.rebuild_visemes(True)
rep = p.export(J())
out = Path(p.dir).parents[1] / 'outputs' / rep['file']
fdir = work / f'{n}_f'; shutil.rmtree(fdir, ignore_errors=True); fdir.mkdir()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(out), '-vf', 'fps=30', '-q:v', '2', str(fdir / '%04d.jpg')], check=True)
fr = sorted(fdir.glob('*.jpg'))[:nf]
dst = HERE / 'out/plates' / n; shutil.rmtree(dst, ignore_errors=True); dst.mkdir(parents=True)
for i, f in enumerate(fr): shutil.copy(f, dst / f'{i + 1:04d}.jpg')
for i in range(len(fr), nf): shutil.copy(fr[-1], dst / f'{i + 1:04d}.jpg')
json.dump({'tracked': info, 'words': [w['w'] for w in words], 'report': rep}, open(work / f'{n}.json', 'w'), ensure_ascii=False, indent=1)
print(n, 'tracked', info, '| report:', {k: rep[k] for k in rep if k in ('passed', 'sync', 'measured_sync', 'edited', 'kept')})
