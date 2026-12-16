#!/usr/bin/env python3
"""After musetalk_shots.sh: find the frames where MuseTalk lost the face and left the old mouth (a one-frame flash
of a different mouth: the owner's "גליצים", 2026-12-16) and rebuild each one from its nearest good MuseTalk frames
on both sides, weighted by distance. The body moves smoothly at 30 fps, so the blend shows no ghost.
  python3 fix_mt.py NAME [NAME ...]      (out/plates_mt/NAME in place; the originals go to out/plates_mt_raw/NAME)"""
import glob, os, shutil, sys
import numpy as np
from PIL import Image
for n in sys.argv[1:]:
    base = 'out/plates_v1/d5' if n == 'd5' else f'out/plates_smooth/{n}'
    fa, fm = sorted(glob.glob(f'{base}/*.jpg')), sorted(glob.glob(f'out/plates_mt/{n}/*.jpg'))
    k = min(len(fa), len(fm))
    sm = lambda f: np.asarray(Image.open(f).convert('L').resize((274, 480)), np.float32)
    A = np.stack([sm(f) for f in fa[:k]]); M = np.stack([sm(f) for f in fm[:k]])
    D = np.abs(M - A); R = (D > 12).mean(0) > .15
    if R.sum() < 50: print(n, 'no edited region found'); continue
    ys, xs = np.where(R); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    ed = D[:, y0:y1, x0:x1].mean((1, 2)); bad = set(np.where(ed < .25 * np.median(ed))[0].tolist())
    if not bad: print(n, 'clean'); continue
    raw = f'out/plates_mt_raw/{n}'
    if not os.path.isdir(raw): shutil.copytree(f'out/plates_mt/{n}', raw)
    good = [i for i in range(k) if i not in bad]
    for i in sorted(bad):
        p = max([g for g in good if g < i], default=None); q = min([g for g in good if g > i], default=None)
        if p is None: p = q
        if q is None: q = p
        fr = sorted(glob.glob(f'{raw}/*.jpg'))
        a = np.asarray(Image.open(fr[p]), np.float32); b = np.asarray(Image.open(fr[q]), np.float32)
        w = 0 if p == q else (i - p) / (q - p)
        Image.fromarray(np.clip(a * (1 - w) + b * w, 0, 255).astype(np.uint8)).save(fm[i], quality=95)
    print(n, 'rebuilt frames', sorted(bad))
