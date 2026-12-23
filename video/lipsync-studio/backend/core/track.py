"""Face and mouth tracking.

Two modes:
  landmarks  face box (yoloface) + 68 landmarks with per-point confidence (2dfan4), short losses carried
             by Lucas-Kanade optical flow, then temporal smoothing.
  roi        the user draws a box around the mouth on one frame; features inside it are tracked by
             optical flow forwards and backwards (similarity transform per frame). For faces the
             detector does not find.

Each frame becomes a dict:
  ok        the mouth can be edited on this frame
  why       reason when not ok
  anchors   3 stable points used to align a mouth asset (eye corners + nose tip, or box points)
  poly      the lower-face polygon a mouth asset may cover
  center    mouth centre, eye  eye distance in px (scale), yaw/roll  head pose estimate
  open/width  mouth opening and width (landmark mode only), conf  mouth landmark confidence
"""
import cv2
import numpy as np
import onnxruntime as ort

from .config import MODELS

_S = {}


def _sess(name):
    if name not in _S:
        path = MODELS / name
        if not path.exists():
            raise FileNotFoundError(f'model {path} is missing: run models/fetch_models.sh')
        o = ort.SessionOptions(); o.intra_op_num_threads = 0
        _S[name] = ort.InferenceSession(str(path), o, providers=ort.get_available_providers())
    return _S[name]


def models_ready():
    return all((MODELS / m).exists() for m in ('yoloface_8n.onnx', '2dfan4.onnx'))


def detect(img, prev=None):
    """Face boxes (x0, y0, x1, y1); with a previous box, the nearest large face wins (no jumping between people)."""
    h, w = img.shape[:2]; k = 640 / max(h, w)
    pad = np.zeros((640, 640, 3), np.uint8)
    r = cv2.resize(img, (int(w * k), int(h * k))); pad[:r.shape[0], :r.shape[1]] = r
    x = (pad[:, :, ::-1].astype(np.float32) / 255).transpose(2, 0, 1)[None]
    o = _sess('yoloface_8n.onnx').run(None, {'input': x})[0][0]
    keep = np.where(o[4] > .35)[0]
    if not len(keep): return None
    boxes = np.array([[o[4, i], *(o[0, i] - o[2, i] / 2, o[1, i] - o[3, i] / 2, o[0, i] + o[2, i] / 2, o[1, i] + o[3, i] / 2)]
                      for i in keep]); boxes[:, 1:] /= k
    area = (boxes[:, 3] - boxes[:, 1]) * (boxes[:, 4] - boxes[:, 2])
    score = boxes[:, 0] * area
    if prev is not None:
        pc = np.array([(prev[0] + prev[2]) / 2, (prev[1] + prev[3]) / 2]); ps = max(prev[2] - prev[0], 1)
        c = np.stack([(boxes[:, 1] + boxes[:, 3]) / 2, (boxes[:, 2] + boxes[:, 4]) / 2], 1)
        score = score / (1 + (np.linalg.norm(c - pc, axis=1) / ps) ** 2 * 4)
    return boxes[int(np.argmax(score)), 1:]


def landmarks(img, box):
    x0, y0, x1, y1 = box; s = max(x1 - x0, y1 - y0) * 1.2; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    M = np.array([[256 / s, 0, 128 - cx * 256 / s], [0, 256 / s, 128 - cy * 256 / s]], np.float32)
    c = cv2.warpAffine(img, M, (256, 256), borderMode=cv2.BORDER_REPLICATE)
    x = (c[:, :, ::-1].astype(np.float32) / 255).transpose(2, 0, 1)[None]
    out = _sess('2dfan4.onnx').run(None, {'input': x})[0][0]
    lm = out[:, :2] / 64 * 256
    return (lm - M[:, 2]) / (256 / s), out[:, 2]


def lower_face_poly(lm):
    """Cheek contour 2..14 below, a line a quarter of the way from the nose base to the upper lip above."""
    down = .25 * (lm[51] - lm[33])
    top = [lm[k] + down for k in (35, 34, 33, 32, 31)]
    return np.array([lm[k] for k in range(2, 15)] + top, np.float32)


def metrics(lm):
    eye = float(np.linalg.norm(lm[45] - lm[36])) + 1e-6
    face_w = np.linalg.norm(lm[16] - lm[0]) + 1e-6
    yaw = float((np.linalg.norm(lm[30] - lm[2]) - np.linalg.norm(lm[14] - lm[30])) / face_w)
    roll = float(np.degrees(np.arctan2(*(lm[45] - lm[36])[::-1])))
    face_h = np.linalg.norm(lm[8] - lm[27]) + 1e-6
    opn = float((np.linalg.norm(lm[62] - lm[66]) + np.linalg.norm(lm[61] - lm[67]) + np.linalg.norm(lm[63] - lm[65])) / 3 / face_h)
    width = float(np.linalg.norm(lm[54] - lm[48]) / eye)
    return {'eye': eye, 'yaw': yaw, 'roll': roll, 'open': opn, 'width': width}


def _entry_from_lm(lm, conf):
    m = metrics(lm)
    return {'ok': True, 'why': '', 'src': 'landmarks', 'lm': lm.round(2).tolist(),
            'anchors': lm[[36, 45, 30]].round(2).tolist(), 'poly': lower_face_poly(lm).round(2).tolist(),
            'center': lm[48:68].mean(0).round(2).tolist(), 'conf': float(np.mean(conf[48:68])), **m}


def _smooth_runs(entries, r):
    """Moving average of the landmarks inside each run of tracked frames; never across a gap."""
    if r <= 0: return
    n = len(entries); i = 0
    while i < n:
        if not entries[i].get('lm'): i += 1; continue
        j = i
        while j < n and entries[j].get('lm'): j += 1
        L = np.array([entries[k]['lm'] for k in range(i, j)], np.float32)
        S = L.copy()
        for k in range(len(L)):
            S[k] = L[max(0, k - r):k + r + 1].mean(0)
        for k in range(i, j):
            e = entries[k]; lm = S[k - i]
            e.update(_entry_from_lm(lm, np.full(68, e['conf'])), ok=e['ok'], why=e['why'], src=e['src'], conf=e['conf'])
        i = j


def track_landmarks(frames, settings, progress=None, total=None):
    entries, prev_box, prev_gray, prev_lm, lost = [], None, None, None, 0
    for idx, img in enumerate(frames):
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        box = detect(img, prev_box)
        e = None
        if box is not None:
            lm, conf = landmarks(img, box)
            e = _entry_from_lm(lm, conf)
            if e['conf'] < settings['min_confidence']:
                e.update(ok=False, why='mouth hidden or unclear (low confidence)')
            prev_box, lost = box, 0
        elif prev_lm is not None and lost < settings['max_flow_gap']:
            p1, st, _ = cv2.calcOpticalFlowPyrLK(prev_gray, gray, prev_lm.reshape(-1, 1, 2).astype(np.float32), None,
                                                 winSize=(31, 31), maxLevel=3)
            if st is not None and st.mean() > .8:
                e = _entry_from_lm(p1.reshape(-1, 2), np.full(68, .5)); e['src'] = 'flow'; lost += 1
        if e is None:
            e = {'ok': False, 'why': 'no face found', 'src': 'none'}
        elif e['eye'] < settings['min_eye_px']:
            e.update(ok=False, why='face too small')
        entries.append(e)
        prev_gray = gray
        prev_lm = np.array(e['lm'], np.float32) if e.get('lm') else None
        if progress and idx % 10 == 0: progress(idx, total)
    _smooth_runs(entries, settings['smooth'])
    return entries


def track_roi(frames, start, box, settings, progress=None):
    """Optical-flow tracking of a user box (x0, y0, x1, y1) from frame `start` in both directions.
    Tracks on grey frames at most 720 px long (memory), reports in full-size pixels."""
    grays, k = [], 1.0
    for f in frames:
        if not grays: k = min(1.0, 720 / max(f.shape[:2]))
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        grays.append(cv2.resize(g, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else g)
    n = len(grays)
    x0, y0, x1, y1 = [v * k for v in box]; w, h = x1 - x0, y1 - y0
    base = np.array([[x0, y0], [x1, y0], [(x0 + x1) / 2, y1]], np.float32)      # 3 anchor points
    ell = cv2.ellipse2Poly((int((x0 + x1) / 2), int((y0 + y1) / 2)), (int(w / 2), int(h / 2)), 0, 0, 360, 12).astype(np.float32)
    T = [None] * n; T[start] = np.eye(3, dtype=np.float32)

    def pts_in(g, M):
        mask = np.zeros_like(g)
        poly = cv2.transform(ell[None], M[:2])[0].astype(np.int32)
        cv2.fillPoly(mask, [poly], 255)
        return cv2.goodFeaturesToTrack(g, 300, .005, 3, mask=mask)

    for direction in (1, -1):
        M = np.eye(3, dtype=np.float32); i = start; held = 0
        while 0 <= i + direction < n:
            j = i + direction; A = None; p0 = pts_in(grays[i], M)
            if p0 is not None and len(p0) >= 6:
                p1, st, _ = cv2.calcOpticalFlowPyrLK(grays[i], grays[j], p0, None, winSize=(25, 25), maxLevel=3)
                pb, st2, _ = cv2.calcOpticalFlowPyrLK(grays[j], grays[i], p1, None, winSize=(25, 25), maxLevel=3)
                good = (st.ravel() == 1) & (st2.ravel() == 1) & (np.linalg.norm(pb - p0, axis=2).ravel() < 2.0)
                if good.sum() >= 6:
                    A, inl = cv2.estimateAffinePartial2D(p0[good], p1[good], method=cv2.RANSAC, ransacReprojThreshold=2.0)
            if A is None:          # a lip deforming or a blink: hold the last position for a few frames
                held += 1
                if held > settings.get('max_flow_gap', 6): break
            else:
                held = 0; M = np.vstack([A, [0, 0, 1]]).astype(np.float32) @ M
            T[j] = M.copy(); i = j
            if progress and j % 10 == 0: progress(j, n)
    entries = []
    for i in range(n):
        if T[i] is None:
            entries.append({'ok': False, 'why': 'lost by optical flow', 'src': 'none'}); continue
        a = cv2.transform(base[None], T[i][:2])[0] / k; poly = cv2.transform(ell[None], T[i][:2])[0] / k
        scale = float(np.sqrt(abs(np.linalg.det(T[i][:2, :2]))))
        entries.append({'ok': True, 'why': '', 'src': 'roi', 'anchors': a.round(2).tolist(), 'poly': poly.round(2).tolist(),
                        'center': poly.mean(0).round(2).tolist(), 'eye': float(w / k * scale), 'yaw': 0.0,
                        'roll': float(np.degrees(np.arctan2(T[i][1, 0], T[i][0, 0]))), 'open': None, 'width': None,
                        'conf': 1.0})
    return entries


def measure_open(img, prev_box=None):
    """Mouth opening of one frame (for the sync check on the output)."""
    box = detect(img, prev_box)
    if box is None: return None, None
    lm, conf = landmarks(img, box)
    return metrics(lm)['open'], box
