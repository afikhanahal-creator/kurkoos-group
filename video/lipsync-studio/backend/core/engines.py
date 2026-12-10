"""Engines. 'viseme' is built in. AI engines are optional plug-ins, run only when installed locally,
and their output is always checked against the original before it is trusted.

MuseTalk (MIT code; its weights carry their own licenses) needs a CUDA or Apple GPU, PyTorch and the
weights in models/musetalk. It is trained on real faces: on a Pixar-style face it may not find the face
or may change it. evaluate() measures exactly that, for any AI result (MuseTalk, LatentSync, Wav2Lip...).
"""
import importlib.util
import os
import subprocess
from pathlib import Path

import cv2
import numpy as np

from . import media, track
from .config import MODELS


def gpu():
    try:
        import torch
        if torch.cuda.is_available(): return f'cuda: {torch.cuda.get_device_name(0)}'
        if getattr(torch.backends, 'mps', None) and torch.backends.mps.is_available(): return 'mps (Apple)'
        return None
    except Exception:
        return None


def list_engines():
    g = gpu(); mt = Path(os.environ.get('MUSETALK_DIR', MODELS / 'musetalk'))
    torch_ok = importlib.util.find_spec('torch') is not None
    why = [] if torch_ok else ['PyTorch is not installed']
    if torch_ok and not g: why.append('no CUDA or Apple GPU found')
    if not (mt / 'scripts' / 'inference.py').exists(): why.append(f'MuseTalk is not installed in {mt}')
    return [
        {'id': 'viseme', 'name': 'Viseme compositing (built in)', 'available': True,
         'note': 'Keeps the original frames; only the mouth region changes. Recommended for cartoon faces.'},
        {'id': 'musetalk', 'name': 'MuseTalk (optional, experimental)', 'available': not why, 'reason': '; '.join(why),
         'note': 'Trained on real faces. Not reliable on Pixar-style characters; every result is checked.'},
    ]


def run_musetalk(video, audio, out_dir):
    """Runs a local MuseTalk checkout (MUSETALK_DIR) on one clip. Returns the result path."""
    mt = Path(os.environ.get('MUSETALK_DIR', MODELS / 'musetalk'))
    cfg = Path(out_dir) / 'musetalk.yaml'
    cfg.write_text(f'task_0:\n  video_path: "{video}"\n  audio_path: "{audio}"\n')
    subprocess.run(['python', 'scripts/inference.py', '--inference_config', str(cfg), '--result_dir', str(out_dir)],
                   cwd=mt, check=True)
    res = sorted(Path(out_dir).rglob('*.mp4'), key=lambda p: p.stat().st_mtime)
    if not res: raise RuntimeError('MuseTalk produced no video')
    return res[-1]


def evaluate(orig_video, ai_video, entries, samples=60):
    """Is an AI result safe to use? Face still found, upper face unchanged, frame outside the lower face unchanged."""
    n = min(media.count_frames(ai_video), len(entries))
    idx = [i for i in np.linspace(0, n - 1, min(samples, n)).astype(int) if entries[i].get('lm')]
    found = drift = 0; outside = []; drifts = []
    for i in idx:
        a, b = media.read_frame(orig_video, i), media.read_frame(ai_video, i)
        if a is None or b is None: continue
        if b.shape != a.shape: b = cv2.resize(b, (a.shape[1], a.shape[0]))
        box = track.detect(b)
        if box is None: continue
        found += 1
        lm_b, _ = track.landmarks(b, box); lm_a = np.array(entries[i]['lm'])
        drifts.append(float(np.linalg.norm(lm_b[17:48] - lm_a[17:48], axis=1).mean() / entries[i]['eye']))
        m = np.ones(a.shape[:2], np.uint8)
        cv2.fillPoly(m, [np.round(np.array(entries[i]['poly'])).astype(np.int32)], 0)
        m = cv2.erode(m, np.ones((15, 15), np.uint8))
        mse = np.mean((a.astype(float) - b.astype(float))[m > 0] ** 2)
        outside.append(10 * np.log10(255 ** 2 / max(mse, 1e-6)))
    rate = found / max(1, len(idx)); drift = float(np.mean(drifts)) if drifts else None
    psnr = float(np.mean(outside)) if outside else None
    problems = []
    if rate < .9: problems.append(f'the face was found on only {rate:.0%} of the sampled frames')
    if drift is not None and drift > .08: problems.append(f'the upper face moved by {drift:.2f} eye distances (identity change)')
    if psnr is not None and psnr < 32: problems.append(f'the frame outside the mouth changed (PSNR {psnr:.1f} dB)')
    return {'sampled': len(idx), 'face_found': rate, 'upper_face_drift': drift, 'outside_psnr_db': psnr,
            'problems': problems, 'usable': not problems,
            'recommendation': 'usable: compare it with the viseme result' if not problems
            else 'use the viseme compositing workflow instead'}
