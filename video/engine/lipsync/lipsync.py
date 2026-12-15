#!/usr/bin/env python3
"""Lip sync in the edit: make a character's mouth follow a voice track.

  python3 lipsync.py run   --frames DIR --audio VO.wav --start 14.24 --fps 30 --out DIR [--face 0.5,0.4]
  python3 lipsync.py score --frames DIR --audio VO.wav --start 14.24 --fps 30
  python3 lipsync.py sheet --frames DIR --out sheet.jpg
  python3 lipsync.py lips  --frames DIR --ai MUSETALK.mp4 --out DIR

run    writes DIR/%04d.jpg: every input frame, the lower face redrawn by Wav2Lip (GAN, 96 px) for the audio
       that plays while that frame is on screen (audio time = start + frame / fps), pasted back only inside a
       feathered mask around the mouth (68 landmarks), so eyes, brows, scarf and background keep the original pixels.
score  prints how well the mouth opening follows the voice: correlation of mouth opening (landmarks) with the
       voice loudness, per frame, at the best lag; > 0.5 reads as in sync, < 0.2 as not.
sheet  contact sheet of the mouth region, for a quick look.

Models (onnx, CPU): wav2lip_gan_96, yoloface_8n, 2dfan4 in $LIPSYNC_MODELS (default /home/user/models/lipsync);
fetch them with fetch_models.sh. Wav2Lip's licence is research / non-commercial: see SKILL.md before using it on a
commercial (Kurkoos) video.
"""
import argparse, glob, os, sys
import numpy as np, cv2, librosa, onnxruntime as ort

MODELS = os.environ.get('LIPSYNC_MODELS', '/home/user/models/lipsync')
_S = {}
def sess(name):
    if name not in _S:
        o = ort.SessionOptions(); o.intra_op_num_threads = os.cpu_count() or 4
        _S[name] = ort.InferenceSession(os.path.join(MODELS, name), o, providers=['CPUExecutionProvider'])
    return _S[name]

# ---------- audio: Wav2Lip's mel spectrogram (16 kHz, hop 200 = 80 mel frames per second) ----------
def mel_of(path, start, dur):
    y, _ = librosa.load(path, sr=16000, mono=True, offset=max(0, start), duration=dur + .5)
    if start < 0: y = np.concatenate([np.zeros(int(-start * 16000)), y])
    y = np.append(y[0], y[1:] - .97 * y[:-1])
    S = np.abs(librosa.stft(y, n_fft=800, hop_length=200, win_length=800))
    M = np.dot(librosa.filters.mel(sr=16000, n_fft=800, n_mels=80, fmin=55, fmax=7600), S)
    M = 20 * np.log10(np.maximum(1e-5, M)) - 20
    return np.clip(8 * ((M + 100) / 100) - 4, -4, 4)

def mel_chunks(mel, n, fps):
    out = []
    for i in range(n):
        s = int(80 * i / fps)
        c = mel[:, s:s + 16]
        if c.shape[1] < 16: c = np.pad(c, ((0, 0), (0, 16 - c.shape[1])), mode='edge')
        out.append(c)
    return np.array(out, np.float32)[:, None]

def loudness(path, start, n, fps):
    y, sr = librosa.load(path, sr=16000, mono=True, offset=max(0, start), duration=n / fps + .2)
    hop = int(sr / fps)
    y = np.pad(y, (0, max(0, n * hop - len(y))))   # past the end of the track: silence
    return np.array([np.sqrt(np.mean(y[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(n)])

# ---------- face: yoloface box, then 68 landmarks ----------
def detect(img, hint=None):
    h, w = img.shape[:2]; k = 640 / max(h, w)
    pad = np.zeros((640, 640, 3), np.uint8); r = cv2.resize(img, (int(w * k), int(h * k))); pad[:r.shape[0], :r.shape[1]] = r
    x = (pad[:, :, ::-1].astype(np.float32) / 255).transpose(2, 0, 1)[None]
    o = sess('yoloface_8n.onnx').run(None, {'input': x})[0][0]
    sc = o[4]; keep = np.where(sc > .3)[0]
    if not len(keep): return None
    boxes = []
    for i in keep:
        cx, cy, bw, bh = o[:4, i] / k
        boxes.append((sc[i], cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2))
    if hint is not None:   # the face nearest the hint (fractions of the frame), weighted by size
        hx, hy = hint[0] * w, hint[1] * h
        boxes.sort(key=lambda b: -(b[0] * (b[3] - b[1]) / (1 + np.hypot((b[1] + b[3]) / 2 - hx, (b[2] + b[4]) / 2 - hy) / w * 4)))
    else:
        boxes.sort(key=lambda b: -(b[0] * (b[3] - b[1]) * (b[4] - b[2])))
    return np.array(boxes[0][1:])

def landmarks(img, box):
    x0, y0, x1, y1 = box; s = max(x1 - x0, y1 - y0) * 1.2; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    M = np.array([[256 / s, 0, 128 - cx * 256 / s], [0, 256 / s, 128 - cy * 256 / s]], np.float32)
    c = cv2.warpAffine(img, M, (256, 256), borderMode=cv2.BORDER_REPLICATE)
    x = (c[:, :, ::-1].astype(np.float32) / 255).transpose(2, 0, 1)[None]
    lm = sess('2dfan4.onnx').run(None, {'input': x})[0][0][:, :2] / 64 * 256
    return (lm - M[:, 2]) / (256 / s)

def smooth(a, r=3):
    a = np.array(a, float); out = a.copy()
    for i in range(len(a)): out[i] = a[max(0, i - r):i + r + 1].mean(0)
    return out

def track(frames, hint):
    boxes, last = [], None
    for f in frames:
        b = detect(f, hint)
        if b is None: b = last
        boxes.append(b); last = b
    if boxes[0] is None:
        nxt = next((b for b in boxes if b is not None), None)
        if nxt is None: return None, None
        boxes = [nxt if b is None else b for b in boxes]
    boxes = smooth(boxes, 2)
    lms = smooth([landmarks(f, b) for f, b in zip(frames, boxes)], 1)
    return boxes, lms

def mouth_open(lm):
    face_h = np.linalg.norm(lm[8] - lm[27]) + 1e-6
    return (np.linalg.norm(lm[62] - lm[66]) + np.linalg.norm(lm[61] - lm[67]) + np.linalg.norm(lm[63] - lm[65])) / 3 / face_h

# ---------- run ----------
def run(a):
    files = sorted(glob.glob(os.path.join(a.frames, '*.jpg')) + glob.glob(os.path.join(a.frames, '*.png')))
    frames = [cv2.imread(f) for f in files]; n = len(frames)
    hint = tuple(map(float, a.face.split(','))) if a.face else None
    boxes, lms = track(frames, hint)
    os.makedirs(a.out, exist_ok=True)
    if boxes is None:
        print('no face found: frames copied unchanged', file=sys.stderr)
        for i, f in enumerate(frames): cv2.imwrite(os.path.join(a.out, f'{i + 1:04d}.jpg'), f, [cv2.IMWRITE_JPEG_QUALITY, 95])
        return
    mels = mel_chunks(mel_of(a.audio, a.start, n / a.fps), n, a.fps)
    crops, Ms = [], []
    for f, lm in zip(frames, lms):
        # square crop on the lower two thirds of the face, as Wav2Lip was trained (face box, chin included)
        x0, y0 = lm[:, 0].min(), lm[:, 1].min(); x1, y1 = lm[:, 0].max(), lm[:, 1].max()
        top = min(lm[19, 1], lm[24, 1]) - (y1 - y0) * .15
        s = max(x1 - x0, y1 - top) * 1.08; cx, cy = (x0 + x1) / 2, (top + y1) / 2 + s * .03
        M = np.array([[96 / s, 0, 48 - cx * 96 / s], [0, 96 / s, 48 - cy * 96 / s]], np.float32)
        crops.append(cv2.warpAffine(f, M, (96, 96), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)); Ms.append(M)
    crops = np.array(crops, np.float32) / 255
    masked = crops.copy(); masked[:, 48:] = 0
    tgt = np.concatenate([masked, crops], 3).transpose(0, 3, 1, 2)
    model = 'wav2lip_96.onnx' if a.plain else 'wav2lip_gan_96.onnx'
    preds = []
    for i in range(0, n, 32):
        preds.append(sess(model).run(None, {'source': mels[i:i + 32], 'target': tgt[i:i + 32]})[0])
    preds = np.clip(np.concatenate(preds).transpose(0, 2, 3, 1) * 255, 0, 255).astype(np.uint8)
    for i, (f, p, M, lm) in enumerate(zip(frames, preds, Ms, lms)):
        h, w = f.shape[:2]
        Mi = cv2.invertAffineTransform(M)
        up = cv2.warpAffine(cv2.resize(p, (384, 384), interpolation=cv2.INTER_CUBIC), np.hstack([Mi[:, :2] * .25, Mi[:, 2:]]),
                            (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        up = cv2.addWeighted(up, 1.6, cv2.GaussianBlur(up, (0, 0), 2.2), -.6, 0)   # give the 96 px mouth back some edge
        # mask: an ellipse over mouth and jaw (landmarks 48-67 and the chin), feathered
        m = np.zeros((h, w), np.float32)
        mouth = lm[48:68]; cxm, cym = mouth.mean(0)
        mw = (mouth[:, 0].max() - mouth[:, 0].min()) * .5 * a.mask_w; mh = (lm[8, 1] - lm[33, 1]) * .62 * a.mask_h
        cv2.ellipse(m, (int(cxm), int(cym + mh * .12)), (int(max(mw, 4)), int(max(mh, 4))), 0, 0, 360, 1, -1)
        fe = max(3, int(mw * .35)) | 1
        m = cv2.GaussianBlur(m, (0, 0), fe / 2)[..., None]
        out = (f * (1 - m) + up * m).astype(np.uint8)
        cv2.imwrite(os.path.join(a.out, f'{i + 1:04d}.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 95])
    print(f'{n} frames → {a.out}')

def score(a):
    files = sorted(glob.glob(os.path.join(a.frames, '*.jpg')) + glob.glob(os.path.join(a.frames, '*.png')))
    frames = [cv2.imread(f) for f in files]; n = len(frames)
    hint = tuple(map(float, a.face.split(','))) if a.face else None
    boxes, lms = track(frames, hint)
    if boxes is None: print('no face'); return
    mo = np.array([mouth_open(l) for l in lms]); ld = loudness(a.audio, a.start, n, a.fps)
    ld = np.log(ld + 1e-4)
    best = (-2, 0)
    for lag in range(-4, 5):
        x = mo[max(0, lag):n + min(0, lag)]; y = ld[max(0, -lag):n - max(0, lag)]
        if len(x) > 5 and x.std() > 0 and y.std() > 0: best = max(best, (float(np.corrcoef(x, y)[0, 1]), lag))
    print(f'sync {best[0]:.2f} at lag {best[1]} frames  (mouth range {mo.min():.3f}-{mo.max():.3f})')
    return best[0]

# ---------- lips: an AI lip-sync result (MuseTalk, LatentSync...) pasted back on the lips only ----------
def lips(a):
    """The AI model redraws the whole lower face in its own smooth style (stubble and skin texture go). Keep only
    its lips, teeth and tongue: the union of both lip contours (original and AI), a little wider, feathered and
    colour-matched, on the original frame. Chin, cheeks, stubble and moustache stay the character's own."""
    files = sorted(glob.glob(os.path.join(a.frames, '*.jpg')) + glob.glob(os.path.join(a.frames, '*.png')))
    frames = [cv2.imread(f) for f in files]
    cap = cv2.VideoCapture(a.ai); ai = []
    while True:
        ok, f = cap.read()
        if not ok: break
        ai.append(f)
    n = min(len(frames), len(ai)); frames, ai = frames[:n], ai[:n]
    ai = [x if x.shape == f.shape else cv2.resize(x, (f.shape[1], f.shape[0])) for x, f in zip(ai, frames)]
    hint = tuple(map(float, a.face.split(','))) if a.face else None
    _, lo = track(frames, hint); _, la = track(ai, hint)
    os.makedirs(a.out, exist_ok=True)
    for i in range(n):
        f, g = frames[i], ai[i]; h, w = f.shape[:2]
        if lo is None or la is None: out = f
        else:
            mw = np.linalg.norm(lo[i][54] - lo[i][48])
            m = np.zeros((h, w), np.uint8)
            for L in (lo[i], la[i]):
                cv2.fillPoly(m, [np.round(L[48:60]).astype(np.int32)], 255)
            m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(mw * a.grow) | 1,) * 2))
            fe = max(2.0, mw * .08)
            mf = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), fe)
            mf = np.clip((mf - .15) / .85, 0, 1)[..., None] * np.clip(m.astype(np.float32)[..., None] / 255 * 4, 0, 1)
            mf = cv2.GaussianBlur(mf[..., 0], (0, 0), fe * .6)[..., None]
            ring = (mf[..., 0] > .02) & (mf[..., 0] < .5)
            gg = g.astype(np.float32)
            if ring.sum() > 30:   # match light and colour to the original around the lips
                A = cv2.cvtColor(f, cv2.COLOR_BGR2Lab).astype(np.float32); B = cv2.cvtColor(g, cv2.COLOR_BGR2Lab).astype(np.float32)
                B += A[ring].mean(0) - B[ring].mean(0)
                gg = cv2.cvtColor(np.clip(B, 0, 255).astype(np.uint8), cv2.COLOR_Lab2BGR).astype(np.float32)
            out = np.clip(f * (1 - mf) + gg * mf, 0, 255).astype(np.uint8)
        cv2.imwrite(os.path.join(a.out, f'{i + 1:04d}.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 95])
    print(f'{n} frames → {a.out}')

def swap(a):
    """Smooth body, synced mouth. --frames: the plate whose motion plays (smooth, never holds); --ai: a folder of
    frames of the same shot whose mouth is on the voice (a frame-picking retime). Each mouth frame is aligned to
    the body frame on the upper face (eyes, nose, brow line: a similarity fit), then only the lips, teeth and the
    skin just around them are laid in, feathered and colour-matched. Frames where the two heads do not fit
    (turned too far apart) keep the body frame as it is."""
    A = [cv2.imread(f) for f in sorted(glob.glob(os.path.join(a.frames, '*.jpg')))]
    B = [cv2.imread(f) for f in sorted(glob.glob(os.path.join(a.ai, '*.jpg')))]
    n = min(len(A), len(B)); A, B = A[:n], B[:n]
    hint = tuple(map(float, a.face.split(','))) if a.face else None
    _, la = track(A, hint); _, lb = track(B, hint)
    os.makedirs(a.out, exist_ok=True)
    if la is None or lb is None:
        for i, f in enumerate(A): cv2.imwrite(os.path.join(a.out, f'{i + 1:04d}.jpg'), f, [cv2.IMWRITE_JPEG_QUALITY, 95])
        print('no face: body frames copied'); return
    idx = list(range(17, 27)) + list(range(27, 36)) + list(range(36, 48)) + [0, 1, 15, 16]
    Ms, ok = [], []
    for i in range(n):
        M, _ = cv2.estimateAffinePartial2D(lb[i][idx].astype(np.float32), la[i][idx].astype(np.float32))
        fh = np.linalg.norm(la[i][8] - la[i][27])
        if M is None: Ms.append(np.eye(2, 3)); ok.append(False); continue
        res = np.mean(np.linalg.norm((lb[i][idx] @ M[:, :2].T + M[:, 2]) - la[i][idx], axis=1)) / fh
        Ms.append(M); ok.append(res < a.fit)
    Ms = smooth(Ms, 1)
    used = 0
    for i in range(n):
        f = A[i]; h, w = f.shape[:2]
        if not ok[i]: cv2.imwrite(os.path.join(a.out, f'{i + 1:04d}.jpg'), f, [cv2.IMWRITE_JPEG_QUALITY, 95]); continue
        M = Ms[i]; g = cv2.warpAffine(B[i], M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        lg = lb[i] @ M[:, :2].T + M[:, 2]; lo = la[i]
        mw = np.linalg.norm(lo[54] - lo[48])
        m = np.zeros((h, w), np.uint8)
        for L in (lo, lg): cv2.fillPoly(m, [np.round(L[48:60]).astype(np.int32)], 255)
        m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(mw * a.grow) | 1,) * 2))
        fe = max(2.0, mw * .12)
        mf = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), fe)[..., None]
        ring = (mf[..., 0] > .05) & (mf[..., 0] < .6)
        gg = g.astype(np.float32)
        if ring.sum() > 30:
            Al = cv2.cvtColor(f, cv2.COLOR_BGR2Lab).astype(np.float32); Bl = cv2.cvtColor(g, cv2.COLOR_BGR2Lab).astype(np.float32)
            Bl += Al[ring].mean(0) - Bl[ring].mean(0)
            gg = cv2.cvtColor(np.clip(Bl, 0, 255).astype(np.uint8), cv2.COLOR_Lab2BGR).astype(np.float32)
        out = np.clip(f * (1 - mf) + gg * mf, 0, 255).astype(np.uint8); used += 1
        cv2.imwrite(os.path.join(a.out, f'{i + 1:04d}.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 95])
    print(f'mouth laid in on {used}/{n} frames')

# ---------- retime: keep the generated frames, choose which one plays when, so the mouth opens on the voice ----------
def norm01(x):
    lo, hi = np.percentile(x, 8), np.percentile(x, 92)
    return np.clip((x - lo) / (hi - lo + 1e-9), 0, 1)

def jaw_drop(img, lm, d):
    """Open the mouth wider by d pixels: the inner mouth stretches, lower lip and chin move down
    as one piece, the neck below takes up the stretch. A negative d lifts the lower lip and closes the mouth
    (the inner mouth is squeezed, never folded). Pixels are moved, never redrawn."""
    if abs(d) < .5: return img
    h, w = img.shape[:2]
    face_h = np.linalg.norm(lm[8] - lm[27]); u = (lm[8] - lm[27]) / face_h; p = np.array([-u[1], u[0]])
    top = lm[62]; s_low = max(np.dot(lm[66] - top, u), .04 * face_h); s_chin = np.dot(lm[8] - top, u)
    half = np.linalg.norm(lm[12] - lm[4]) / 2; mc = (lm[48] + lm[54]) / 2
    x0, x1 = int(max(0, mc[0] - 2 * face_h)), int(min(w, mc[0] + 2 * face_h))
    y0, y1 = int(max(0, top[1] - .2 * face_h)), int(min(h, lm[8][1] + 1.2 * face_h))
    if x1 <= x0 or y1 <= y0: return img
    X, Y = np.meshgrid(np.arange(x0, x1, dtype=np.float32), np.arange(y0, y1, dtype=np.float32))
    S = (X - top[0]) * u[0] + (Y - top[1]) * u[1]; Q = np.abs((X - mc[0]) * p[0] + (Y - mc[1]) * p[1])
    ss = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    ws = np.where(S < s_chin, ss(S / s_low), 1 - ss((S - s_chin) / (.9 * face_h)))
    ws[S <= 0] = 0
    wq = 1 - ss((Q - half * .8) / (.35 * face_h))
    D = d * ws * wq
    out = img.copy()
    out[y0:y1, x0:x1] = cv2.remap(img, (X - D * u[0]).astype(np.float32), (Y - D * u[1]).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return out

def retime(a):
    files = sorted(glob.glob(os.path.join(a.frames, '*.jpg')) + glob.glob(os.path.join(a.frames, '*.png')))
    frames = [cv2.imread(f) for f in files]; ns = len(frames)
    hint = tuple(map(float, a.face.split(','))) if a.face else None
    boxes, lms = track(frames, hint)
    n = int(round(a.dur * a.fps)); os.makedirs(a.out, exist_ok=True)
    if boxes is None:
        print('no face found: plain speed', file=sys.stderr); path = [min(ns - 1, int(j * a.src_fps / a.fps)) for j in range(n)]
    else:
        mo = norm01(np.array([mouth_open(l) for l in lms]))
        ld = norm01(np.log(loudness(a.audio, a.start + a.lead / a.fps, n, a.fps) + 1e-4)) ** a.open
        # dynamic programming: source index never goes back, steps 0..3 source frames per output frame;
        # cost = mouth mismatch + a price for leaving natural speed + a price for long holds
        nat = a.src_fps / a.fps; steps = [0, 1, 2, 3]
        INF = 1e18
        if a.smooth:
            # smooth: the picture never holds and never jumps. Feed a motion-interpolated source (--src-fps 60);
            # each output frame moves 1..4 source frames ahead, and the speed may only ramp gently
            # (a price on every change of step), so the body moves like a speed ramp, not stop motion.
            steps = [s for s in range(1, int(np.ceil(nat * 2)) + 1)]; K = len(steps)
            D = np.full((n, K, ns), INF); B = np.zeros((n, K, ns), int)
            for k, st in enumerate(steps): D[0][k] = np.abs(mo - ld[0]) + a.start_cost * np.arange(ns) / ns
            for j in range(1, n):
                for k, st in enumerate(steps):
                    best = np.full(ns, INF); arg = np.zeros(ns, int)
                    for q, sq in enumerate(steps):
                        pen = a.speed * (st - nat) ** 2 + a.ramp * (st - sq) ** 2
                        prev = np.full(ns, INF); prev[st:] = D[j - 1][q][:ns - st] + pen
                        better = prev < best; best[better] = prev[better]; arg[better] = q
                    D[j][k] = best + np.abs(mo - ld[j]); B[j][k] = arg
            k, i = np.unravel_index(int(np.argmin(D[-1])), D[-1].shape); path = [int(i)]
            for j in range(n - 1, 0, -1): q = B[j][k][i]; i -= steps[k]; k = q; path.append(int(i))
            path = path[::-1]
        else:
            D = np.full((n, ns), INF); B = np.zeros((n, ns), int)
            D[0] = np.abs(mo - ld[0]) + a.start_cost * np.arange(ns) / ns
            for j in range(1, n):
                for st in steps:
                    pen = a.speed * abs(st - nat) ** 2
                    prev = np.full(ns, INF); prev[st:] = D[j - 1][:ns - st] + pen
                    better = prev < D[j]; D[j][better] = prev[better]; B[j][better] = st
                D[j] += np.abs(mo - ld[j])
            i = int(np.argmin(D[-1])); path = [i]
            for j in range(n - 1, 0, -1): i -= B[j][i]; path.append(i)
            path = path[::-1]
        st_used = np.diff(path); print(f'steps: holds {int(np.sum(st_used == 0))}, min {st_used.min()}, max {st_used.max()}, mean {st_used.mean():.2f} (natural {nat:.2f})')
        talk = ld > .25
        print(f'mouth opening while speaking: {np.mean([mouth_open(lms[i]) for i, t in zip(path, talk) if t]):.3f} (source mean {np.mean([mouth_open(l) for l in lms]):.3f})')
        print(f'retimed {ns} source frames into {n}: mouth/voice mismatch {np.mean(np.abs(mo[path] - ld)):.2f} (plain speed {np.mean(np.abs(mo[np.minimum(ns - 1, (np.arange(n) * nat).astype(int))] - ld)):.2f})')
    if boxes is not None and (a.jaw > 0 or a.close > 0):
        # pixar push: drop the jaw with the voice, never on a closed mouth; on a pause or a closure (ב, מ, פ)
        # the voice dips: lift the lower lip so a mouth the source left open shuts
        mo_raw = np.array([mouth_open(l) for l in lms]); ref = np.percentile(mo_raw, 70) + 1e-6
        def gap(l):
            u = (l[8] - l[27]) / (np.linalg.norm(l[8] - l[27]) + 1e-6)
            return max(0.0, float(np.mean([np.dot(l[66] - l[62], u), np.dot(l[67] - l[61], u), np.dot(l[65] - l[63], u)])))
        dd = []
        for j, i in enumerate(path):
            d = a.jaw * np.linalg.norm(lms[i][8] - lms[i][27]) * ld[j] * min(1, mo_raw[i] / ref)
            if ld[j] < a.close_below: d -= a.close * gap(lms[i]) * min(1, (a.close_below - ld[j]) / (a.close_below * .6))
            dd.append(d)
        dd = smooth(dd, 1)
        out = [jaw_drop(frames[i], lms[i], float(dd[j])) for j, i in enumerate(path)]
        print(f'jaw drop: up to {max(dd):.1f}px, mean while speaking {np.mean(dd[talk]):.1f}px; closes {int(np.sum(dd < -.5))} frames by up to {-min(dd):.1f}px')
    else:
        out = [frames[i] for i in path]
    for j, f in enumerate(out): cv2.imwrite(os.path.join(a.out, f'{j + 1:04d}.jpg'), f, [cv2.IMWRITE_JPEG_QUALITY, 95])

def sheet(a):
    files = sorted(glob.glob(os.path.join(a.frames, '*.jpg')))[::a.step][:40]
    ims = [cv2.resize(cv2.imread(f), (0, 0), fx=.25, fy=.25) for f in files]
    rows = [np.hstack(ims[i:i + 8] + [np.zeros_like(ims[0])] * (8 - len(ims[i:i + 8]))) for i in range(0, len(ims), 8)]
    cv2.imwrite(a.out, np.vstack(rows))

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('cmd', choices=['run', 'retime', 'score', 'sheet', 'lips', 'swap'])
    p.add_argument('--frames'); p.add_argument('--audio'); p.add_argument('--start', type=float, default=0)
    p.add_argument('--fps', type=float, default=30); p.add_argument('--out'); p.add_argument('--face')
    p.add_argument('--plain', action='store_true', help='wav2lip_96 instead of the GAN model (softer, steadier)')
    p.add_argument('--mask-w', type=float, default=1.35); p.add_argument('--mask-h', type=float, default=1.0)
    p.add_argument('--step', type=int, default=4)
    p.add_argument('--ai', help='lips: the AI lip-sync video'); p.add_argument('--grow', type=float, default=.18, help='lips: widen the lip mask by this share of the mouth width')
    p.add_argument('--fit', type=float, default=.04, help='swap: largest upper-face misfit (share of face height) to lay the mouth in')
    p.add_argument('--dur', type=float, help='retime: seconds of output'); p.add_argument('--src-fps', type=float, default=24)
    p.add_argument('--speed', type=float, default=.08, help='retime: price for leaving natural speed')
    p.add_argument('--smooth', action='store_true', help='retime: never hold or jump; speed ramps gently (use a 60 fps motion-interpolated source)')
    p.add_argument('--ramp', type=float, default=.15, help='retime --smooth: price for every change of speed')
    p.add_argument('--start-cost', type=float, default=.5, help='retime: price for starting late in the source')
    p.add_argument('--open', type=float, default=1, help='retime: < 1 opens the mouth wider while speaking (0.5 = wide)')
    p.add_argument('--jaw', type=float, default=0, help='retime: drop the jaw with the voice, as a share of face height (0.08 = wide Pixar mouth)')
    p.add_argument('--close', type=float, default=0, help='retime: on a voice dip, lift the lower lip by this share of the lip gap (0.9 = almost shut)')
    p.add_argument('--close-below', type=float, default=.3, help='retime: voice level (0-1) under which the mouth closes')
    p.add_argument('--lead', type=float, default=1, help='retime: mouth opens this many frames before the sound')
    a = p.parse_args(); {'run': run, 'retime': retime, 'score': score, 'sheet': sheet, 'lips': lips, 'swap': swap}[a.cmd](a)
