"""The character profile: one or more mouth assets per shape.

An asset is either
  crop  a lower-face crop from a real frame of the video, with the 3 anchor points and the face polygon
        it was cut with (so it can be laid back on any frame of the same character), or
  png   a transparent PNG the user drew or exported elsewhere, placed by hand on the mouth.
Nothing is generated: a shape without a suitable frame stays empty and falls back to its neighbour.
"""
import json
import shutil
import time
from pathlib import Path

import cv2
import numpy as np

from .config import PROFILES
from .visemes import VISEMES

RELIABLE = {'REST', 'MBP', 'AA', 'EE', 'OO', 'WQ', 'SZ'}    # shapes the landmarks can find on their own


def empty_profile(name='character'):
    return {'name': name, 'visemes': {v['id']: [] for v in VISEMES},
            'adjust': {'global': {'scale': 1.0, 'dx': 0.0, 'dy': 0.0, 'rot': 0.0}}, 'updated': time.time()}


def load(d: Path):
    p = d / 'profile.json'
    return json.loads(p.read_text()) if p.exists() else empty_profile()


def save(d: Path, prof):
    d.mkdir(parents=True, exist_ok=True); prof['updated'] = time.time()
    (d / 'profile.json').write_text(json.dumps(prof, ensure_ascii=False, indent=1))


def _feather_mask(shape, poly, grow, sigma):
    m = np.zeros(shape, np.uint8)
    c = poly.mean(0); poly = c + (poly - c) * grow
    cv2.fillPoly(m, [np.round(poly).astype(np.int32)], 255)
    m = m.astype(np.float32) / 255
    if sigma > .5: m = cv2.GaussianBlur(m, (0, 0), sigma)
    return m


def crop(d: Path, prof, img, entry, viseme, frame, settings, source='', auto=False, replace=False):
    """Cut the lower face of `frame` into an RGBA asset for `viseme`."""
    if not entry.get('ok'): raise ValueError(f'frame {frame}: {entry.get("why") or "no mouth tracked"}')
    poly = np.array(entry['poly'], np.float32); eye = entry['eye']; h, w = img.shape[:2]
    m = .5 * eye
    x0, y0 = np.floor(poly.min(0) - m).astype(int); x1, y1 = np.ceil(poly.max(0) + m).astype(int)
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
    rgb = img[y0:y1, x0:x1]
    a = _feather_mask(rgb.shape[:2], poly - [x0, y0], 1.06, settings['feather'] * eye)
    rgba = np.dstack([rgb, np.round(a * 255).astype(np.uint8)])
    items = [] if replace else prof['visemes'].setdefault(viseme, [])
    name = f'{viseme}_{frame}_{int(time.time() * 1000) % 100000}.png'
    d.mkdir(parents=True, exist_ok=True)
    if not cv2.imwrite(str(d / name), rgba): raise IOError(f'could not write {d / name}')
    item = {'file': name, 'kind': 'crop', 'anchors': (np.array(entry['anchors']) - [x0, y0]).round(2).tolist(),
            'poly': (poly - [x0, y0]).round(2).tolist(), 'yaw': entry.get('yaw', 0), 'eye': eye,
            'open': entry.get('open'), 'width': entry.get('width'), 'frame': frame, 'source': source, 'auto': auto}
    items.append(item); prof['visemes'][viseme] = items
    return item


def add_png(d: Path, prof, data: bytes, viseme):
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_UNCHANGED)
    if img is None: raise ValueError('not an image')
    if img.ndim == 2: img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGRA)
    if img.shape[2] == 3:
        raise ValueError('the PNG needs a transparent background (an alpha channel)')
    name = f'{viseme}_png_{int(time.time() * 1000) % 100000}.png'
    d.mkdir(parents=True, exist_ok=True)
    if not cv2.imwrite(str(d / name), img): raise IOError(f'could not write {d / name}')
    item = {'file': name, 'kind': 'png', 'w': img.shape[1], 'h': img.shape[0], 'auto': False}
    prof['visemes'].setdefault(viseme, []).append(item)
    return item


def suggest(entries, k=6):
    """Candidate frames for each shape, from the mouth measurements. Frontal, confident frames only."""
    idx = [i for i, e in enumerate(entries) if e.get('ok') and e.get('open') is not None
           and abs(e.get('yaw', 0)) < .14 and e.get('conf', 0) > .45]
    if len(idx) < 3: return {v['id']: [] for v in VISEMES}
    eyes = np.array([entries[i]['eye'] for i in idx]); size_pen = np.abs(eyes / np.median(eyes) - 1) * 2
    o = np.array([entries[i]['open'] for i in idx]); w = np.array([entries[i]['width'] for i in idx])
    on = (o - o.min()) / (np.ptp(o) + 1e-6); wn = (w - np.percentile(w, 5)) / (np.percentile(w, 95) - np.percentile(w, 5) + 1e-6)
    score = {
        'REST': -on * 4 - np.abs(wn - .5), 'MBP': -on * 5 - np.abs(wn - .45) * .5,
        'AA': -np.abs(on - .8) * 3 + wn * .2, 'EE': wn * 2 - np.abs(on - .3) * 2,
        'OO': -wn * 2 - np.abs(on - .45) * 2, 'WQ': -wn * 2 - np.abs(on - .15) * 2,
        'SZ': -np.abs(on - .12) * 3 - np.abs(wn - .6), 'FV': -np.abs(on - .08) * 3 - np.abs(wn - .5),
        'L': -np.abs(on - .4) * 2 - np.abs(wn - .5), 'TH': -np.abs(on - .3) * 2 - np.abs(wn - .5),
    }
    # absolute limits so a screaming-only clip does not offer an open mouth as "closed"
    valid = {'REST': o < .045, 'MBP': o < .035, 'AA': o > .12, 'SZ': (o > .01) & (o < .09)}
    out = {}
    for v, s in score.items():
        order = np.argsort(-(s - size_pen)); picks = []
        for j in order:
            if v in valid and not valid[v][j]: continue
            f = idx[j]
            if all(abs(f - p) >= 4 for p in picks): picks.append(f)
            if len(picks) >= k: break
        out[v] = [{'f': int(f), 'open': round(entries[f]['open'], 4), 'width': round(entries[f]['width'], 3)} for f in picks]
    return out


def auto_fill(d: Path, prof, sugg, frame_reader, entries, settings, source=''):
    """Fill the empty shapes that landmarks can judge, from the best candidate frame. Marked auto (to check)."""
    filled = []
    for v, cands in sugg.items():
        if v not in RELIABLE or prof['visemes'].get(v) or not cands: continue
        k = settings.get('variants', 3) if v in ('AA', 'REST', 'EE', 'OO', 'MBP') else 1
        for c in cands[:k]:
            img = frame_reader(c['f'])
            if img is None: continue
            crop(d, prof, img, entries[c['f']], v, c['f'], settings, source=source, auto=True)
        filled.append(v)
    return filled


def save_as(d: Path, prof, name):
    safe = ''.join(c for c in name if c.isalnum() or c in '-_ ').strip().replace(' ', '_') or 'character'
    dst = PROFILES / safe
    if dst.exists(): shutil.rmtree(dst)
    shutil.copytree(d, dst); p = load(dst); p['name'] = name; save(dst, p)
    return safe


def list_saved():
    out = []
    for p in sorted(PROFILES.iterdir()):
        if (p / 'profile.json').exists():
            j = json.loads((p / 'profile.json').read_text())
            out.append({'id': p.name, 'name': j.get('name', p.name),
                        'shapes': sorted(k for k, v in j['visemes'].items() if v)})
    return out


def load_saved(d: Path, pid):
    src = PROFILES / pid
    if not (src / 'profile.json').exists(): raise FileNotFoundError(pid)
    if d.exists(): shutil.rmtree(d)
    shutil.copytree(src, d)
    return load(d)
