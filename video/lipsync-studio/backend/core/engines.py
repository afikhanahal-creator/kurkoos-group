"""Engines. 'viseme' is built in. AI engines are optional plug-ins, run only when installed locally,
and their output is always checked against the original before it is trusted.

MuseTalk 1.5 (MIT code; its weights carry their own licenses) lives in models/musetalk with its own
Python environment (install/install_musetalk.sh). A GPU is much faster; the CPU works, slowly. It is trained on real faces: on a Pixar-style face it may not find the face
or may change it. evaluate() measures exactly that, for any AI result (MuseTalk, LatentSync, Wav2Lip...).
"""
import importlib.util
import os
import shutil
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


def _mt_dir():
    return Path(os.environ.get('MUSETALK_DIR', MODELS / 'musetalk'))


def _mt_python():
    """MuseTalk runs in its own environment (old PyTorch + MMLab), never in the studio's."""
    env = os.environ.get('MUSETALK_PYTHON')
    if env: return env
    for c in ('.venv/bin/python', '.venv/Scripts/python.exe'):
        if (_mt_dir() / c).exists(): return str(_mt_dir() / c)
    return None


def _mt_gpu(py):
    try:
        r = subprocess.run([py, '-c', 'import torch;print(torch.cuda.is_available() or '
                            '(getattr(torch.backends,"mps",None) is not None and torch.backends.mps.is_available()))'],
                           capture_output=True, text=True, timeout=60)
        return r.stdout.strip() == 'True'
    except Exception:
        return False


def list_engines():
    mt = _mt_dir(); py = _mt_python(); why = []
    if not (mt / 'scripts' / 'inference.py').exists(): why.append(f'MuseTalk is not installed in {mt}')
    elif not py: why.append('no Python environment for MuseTalk (models/musetalk/.venv or MUSETALK_PYTHON)')
    elif not (mt / 'models' / 'musetalkV15' / 'unet.pth').exists(): why.append('MuseTalk v1.5 weights are missing')
    note = 'Trained on real faces. Redraws the lower face: check the result; on Pixar faces it can soften the skin and lose stubble.'
    if not why and py and not _mt_gpu(py): note += ' Running on the CPU: about 3 minutes per second of video.'
    return [
        {'id': 'viseme', 'name': 'Viseme compositing (built in)', 'available': True,
         'note': 'Keeps the original frames; only the mouth region changes. Recommended for cartoon faces.'},
        {'id': 'musetalk', 'name': 'MuseTalk 1.5 (optional, experimental)', 'available': not why, 'reason': '; '.join(why),
         'note': note},
    ]


def run_musetalk(video, audio, out_dir, fps, bbox_shift=0):
    """Runs the local MuseTalk 1.5 checkout on one clip, in its own environment. Returns the result path."""
    mt = _mt_dir(); out_dir = Path(out_dir); out_dir.mkdir(parents=True, exist_ok=True)
    cfg = out_dir / 'musetalk.yaml'
    cfg.write_text(f'task_0:\n  video_path: "{Path(video).resolve()}"\n  audio_path: "{Path(audio).resolve()}"\n'
                   f'  bbox_shift: {int(bbox_shift)}\n')
    ff = shutil.which('ffmpeg')
    subprocess.run([_mt_python(), '-m', 'scripts.inference', '--inference_config', str(cfg), '--result_dir', str(out_dir),
                    '--version', 'v15', '--unet_model_path', 'models/musetalkV15/unet.pth',
                    '--unet_config', 'models/musetalkV15/musetalk.json', '--fps', str(round(fps)),
                    '--batch_size', '4', '--ffmpeg_path', str(Path(ff).parent) if ff else './'],
                   cwd=mt, check=True)
    res = sorted(out_dir.rglob('*.mp4'), key=lambda p: p.stat().st_mtime)
    if not res: raise RuntimeError('MuseTalk produced no video')
    return res[-1]


def evaluate(orig_video, ai_video, entries, samples=60):
    """Is an AI result safe to use? Face still found, upper face unchanged, frame outside the lower face unchanged."""
    n = min(media.count_frames(ai_video), len(entries))
    idx = [i for i in np.linspace(0, n - 1, min(samples, n)).astype(int) if entries[i].get('lm')]
    found = drift = 0; outside = []; drifts = []; detail = []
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
        low = np.zeros(a.shape[:2], np.uint8)
        cv2.fillPoly(low, [np.round(np.array(entries[i]['poly'])).astype(np.int32)], 1)
        la = cv2.Laplacian(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), cv2.CV_64F)[low > 0].var()
        lb = cv2.Laplacian(cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), cv2.CV_64F)[low > 0].var()
        detail.append(lb / max(la, 1e-6))
        outside.append(10 * np.log10(255 ** 2 / max(mse, 1e-6)))
    rate = found / max(1, len(idx)); drift = float(np.mean(drifts)) if drifts else None
    psnr = float(np.mean(outside)) if outside else None
    keep = float(np.median(detail)) if detail else None
    problems = []
    if keep is not None and keep < .6:
        problems.append(f'the lower face lost {1 - keep:.0%} of its fine detail (stubble, skin texture): the character looks different')
    if rate < .9: problems.append(f'the face was found on only {rate:.0%} of the sampled frames')
    if drift is not None and drift > .08: problems.append(f'the upper face moved by {drift:.2f} eye distances (identity change)')
    if psnr is not None and psnr < 32: problems.append(f'the frame outside the mouth changed (PSNR {psnr:.1f} dB)')
    return {'sampled': len(idx), 'face_found': rate, 'upper_face_drift': drift, 'outside_psnr_db': psnr, 'lower_face_detail': keep,
            'problems': problems, 'usable': not problems,
            'recommendation': 'usable: compare it with the viseme result' if not problems
            else 'use the viseme compositing workflow instead'}
