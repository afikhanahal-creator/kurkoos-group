"""Invariants of the studio that need no model weights: run with `python -m pytest backend/tests` from the
studio folder (or `python backend/tests/test_core.py`)."""
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import visemes as V                     # noqa: E402
from core.composite import Renderer               # noqa: E402
from core.config import DEFAULT_SETTINGS          # noqa: E402
from core.qa import QA                            # noqa: E402


def _face_entry():
    """A frontal 68-point layout on a 400x400 frame (eyes 100 px apart, mouth at y≈260)."""
    lm = np.zeros((68, 2))
    lm[0:17] = [(120 + 160 * i / 16, 200 + 120 * np.sin(np.pi * i / 16)) for i in range(17)]   # jaw, chin = lm8
    lm[27:31] = [(200, 170 + 15 * i) for i in range(4)]; lm[30] = (200, 225)
    lm[36:42] = [(150 + 5 * i, 180) for i in range(6)]; lm[42:48] = [(225 + 5 * i, 180) for i in range(6)]
    lm[48:60] = [(175 + 50 * (1 - np.cos(np.pi * i / 6)) / 2 if i <= 6 else 225 - 50 * (1 - np.cos(np.pi * (i - 6) / 6)) / 2,
                  255 + 6 * np.sin(np.pi * i / 6)) for i in range(12)]
    lm[60:68] = lm[48:56:1][:8]; lm[62] = (200, 255); lm[66] = (200, 262)
    return {'ok': True, 'lm': lm.tolist(), 'eye': 100.0, 'yaw': 0.0, 'roll': 0.0, 'center': [200.0, 258.0],
            'anchors': [lm[36].tolist(), lm[45].tolist(), lm[30].tolist()]}


def test_png_mouth_changes_only_the_masked_pixels(tmp_path=None):
    tmp = Path(tmp_path or '/tmp/lipsync_studio_test'); tmp.mkdir(parents=True, exist_ok=True)
    asset = np.zeros((40, 80, 4), np.uint8); cv2.ellipse(asset, (40, 20), (35, 15), 0, 0, 360, (20, 20, 200, 255), -1)
    cv2.imwrite(str(tmp / 'AA.png'), asset)
    prof = {'visemes': {'AA': [{'file': 'AA.png', 'kind': 'png', 'w': 80, 'h': 40}]}}
    rng = np.random.default_rng(0); img = rng.integers(0, 255, (400, 400, 3), np.uint8)
    r = Renderer(tmp, prof, [_face_entry()], [{'f': 0, 'v': 'AA'}], dict(DEFAULT_SETTINGS, color_match=0))
    out, mask, status = r.render(img, 0)
    assert status.startswith('applied'), status
    x0, y0, a = mask
    full = np.zeros(img.shape[:2], bool); full[y0:y0 + a.shape[0], x0:x0 + a.shape[1]] = a > 0
    changed = np.any(out != img, axis=2)
    assert changed.any(), 'nothing was pasted'
    assert not (changed & ~full).any(), 'a pixel outside the mouth mask changed'


def test_hidden_mouth_keeps_the_original_frame():
    img = np.full((100, 100, 3), 77, np.uint8)
    r = Renderer(Path('.'), {'visemes': {}}, [{'ok': False, 'why': 'mouth hidden'}], [{'f': 0, 'v': 'AA'}], DEFAULT_SETTINGS)
    out, mask, status = r.render(img, 0)
    assert mask is None and status == 'kept: mouth hidden' and (out == img).all()


def test_missing_shape_falls_back():
    assert V.FALLBACK['FV'][0] == 'SZ' and 'MBP' in V.FALLBACK['REST']


def test_keyframes_roundtrip_and_short_closure_survives():
    per = ['REST'] * 5 + ['AA'] * 6 + ['MBP'] + ['AA'] * 4 + ['EE']
    keys = V.keyframes_from_frames(per, min_hold=2)
    back = V.frames_from_keyframes(keys, len(per))
    assert back[11] == 'MBP', 'a one-frame lip closure must not be merged away'
    assert back[:5] == ['REST'] * 5 and len(back) == len(per)


def test_qa_flags_a_pixel_outside_the_mask():
    n = 3; settings = dict(DEFAULT_SETTINGS)
    qa = QA(n, 24, [False, True, False], np.zeros(n), settings, measure_sync=False)
    orig = np.zeros((50, 50, 3), np.uint8); out = orig.copy(); out[0, 0] = 255     # outside the mask
    a = np.ones((10, 10), np.float32)
    qa.frame(1, orig, out, (20, 20, a), 'applied: AA', False)
    rep = qa.report([{'ok': True}] * n, 1.0, 1.0, True)
    first = next(c for c in rep['checks'] if 'outside' in c['name'])
    assert not first['ok'], first


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'): fn(); print('ok', name)
