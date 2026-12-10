"""Lay a mouth asset on a frame: align by stable points, feathered mask, light match, cross-fade.

Only pixels where the mask is above zero change. A frame whose mouth is hidden, too small or turned
away from every asset keeps its original pixels, and the reason is recorded.
"""
from pathlib import Path

import cv2
import numpy as np

from . import visemes as V


def _adj(prof, v):
    g = prof.get('adjust', {}).get('global', {}); s = prof.get('adjust', {}).get(v, {})
    return {k: (g.get(k, 1.0 if k == 'scale' else 0.0) * s.get(k, 1.0) if k == 'scale'
                else g.get(k, 0.0) + s.get(k, 0.0)) for k in ('scale', 'dx', 'dy', 'rot')}


class Renderer:
    def __init__(self, profile_dir: Path, prof, entries, keys, settings):
        self.dir, self.prof, self.entries, self.settings = Path(profile_dir), prof, entries, settings
        self.keys = sorted(keys, key=lambda k: k['f']); self._img = {}; self._choice = {}
        self._starts = [k['f'] for k in self.keys]

    # ---- assets ----
    def _load(self, item):
        if item['file'] not in self._img:
            im = cv2.imread(str(self.dir / item['file']), cv2.IMREAD_UNCHANGED)
            self._img[item['file']] = im.astype(np.float32) / 255 if im is not None else None
        return self._img[item['file']]

    def _run_start(self, f, v):
        import bisect
        i = bisect.bisect_right(self._starts, f) - 1
        while i > 0 and self.keys[i]['v'] != v: i -= 1
        return self._starts[i] if i >= 0 else 0

    def _pick_locked(self, v, e, f):
        """One asset per shape for the whole run of that shape: no variant switching inside a sound."""
        key = (self._run_start(f, v), v)
        got = self._choice.get(key)
        if got is not None:
            it, sv = got
            if it['kind'] != 'crop' or abs(it.get('yaw', 0) - e.get('yaw', 0)) <= self.settings['max_yaw_diff']:
                return got, None
        got, why = self._pick(v, e)
        if got is not None: self._choice[key] = got
        return got, why

    def _pick(self, v, e):
        """The asset for shape v on this frame, or (None, reason). Among several assets of one shape the one
        shot from the closest head angle and with the chin closest to this frame's chin wins (least stretch)."""
        tried = [v] + V.FALLBACK.get(v, [])
        for sv in tried:
            items = [it for it in self.prof['visemes'].get(sv, []) if self._load(it) is not None]
            if not items: continue
            crops = []
            for it in items:
                if it['kind'] != 'crop': continue
                yd = abs(it.get('yaw', 0) - e.get('yaw', 0))
                if yd > self.settings['max_yaw_diff']: continue
                jd = abs(self._chin_shift(it, self._matrix(it, e, sv), e)) / e['eye']
                crops.append((jd + 2 * yd, it))
            if crops:
                return (min(crops, key=lambda c: c[0])[1], sv), None
            pngs = [it for it in items if it['kind'] == 'png']
            if pngs: return (pngs[0], sv), None
            return None, 'head turned away from every mouth asset'
        return None, f'no mouth asset for {v}'

    def _matrix(self, item, e, v):
        a = _adj(self.prof, v); c = np.array(e['center'], np.float64); eye = e['eye']
        if item['kind'] == 'crop':
            M0 = cv2.getAffineTransform(np.float32(item['anchors']), np.float32(e['anchors'])).astype(np.float64)
        else:   # a free PNG: centred on the mouth, 1.6 eye distances wide, turned with the head
            w, h = item['w'], item['h']; s = 1.6 * eye / w; r = np.radians(e.get('roll', 0))
            R = np.array([[np.cos(r), -np.sin(r)], [np.sin(r), np.cos(r)]]) * s
            M0 = np.hstack([R, (c - R @ [w / 2, h / 2])[:, None]])
        r = np.radians(a['rot']); R = np.array([[np.cos(r), -np.sin(r)], [np.sin(r), np.cos(r)]]) * a['scale']
        t = c + np.array([a['dx'], a['dy']]) * eye - R @ c
        A = np.hstack([R, t[:, None]])
        return np.vstack([A, [0, 0, 1]]) @ np.vstack([M0, [0, 0, 1]])

    @staticmethod
    def _bbox(M, w, h, W, H):
        P = M @ np.array([[0, 0, 1], [w, 0, 1], [0, h, 1], [w, h, 1]], float).T
        x0, y0 = np.floor(P[:2].min(1)).astype(int); x1, y1 = np.ceil(P[:2].max(1)).astype(int)
        return max(0, x0), max(0, y0), min(W, x1), min(H, y1)

    def _warp(self, item, M, box, e):
        x0, y0, x1, y1 = box; im = self._load(item); h, w = im.shape[:2]
        Mb = M[:2].copy(); Mb[:, 2] -= [x0, y0]; size = (x1 - x0, y1 - y0)
        rgba = cv2.warpAffine(im, Mb, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        rgb, alpha = np.clip(rgba[..., :3], 0, 1), np.clip(rgba[..., 3], 0, 1)
        if item['kind'] == 'crop':
            feather = max(1.5, self.settings['feather'] * e['eye'])
            P = (M[:2] @ np.hstack([np.array(item['poly']), np.ones((len(item['poly']), 1))]).T).T - [x0, y0]
            m = np.zeros((size[1], size[0]), np.uint8)
            cv2.fillPoly(m, [np.round(P).astype(np.int32)], 255)
            dist = cv2.distanceTransform(m, cv2.DIST_L2, 5)
            t = np.clip(dist / (2 * feather), 0, 1)
            alpha = (t * t * (3 - 2 * t)).astype(np.float32)
        return rgb, alpha

    @staticmethod
    def jaw_warp(img, e, d):
        """Move the frame's own lower lip, chin and jaw by d px along the face's down axis: the inner mouth
        stretches (or closes), the neck below takes up the change. Returns (frame, (x0, y0, changed mask))."""
        if abs(d) < .5 or not e.get('lm'): return img, None
        lm = np.array(e['lm']); H, W = img.shape[:2]
        face_h = np.linalg.norm(lm[8] - lm[27]) + 1e-6; u = (lm[8] - lm[27]) / face_h
        top = lm[62]; s_low = max(np.dot(lm[66] - top, u), .04 * face_h); s_chin = np.dot(lm[8] - top, u)
        half = np.linalg.norm(lm[12] - lm[4]) / 2; mc = (lm[48] + lm[54]) / 2; p = np.array([-u[1], u[0]])
        x0, x1 = int(max(0, mc[0] - 1.6 * face_h)), int(min(W, mc[0] + 1.6 * face_h))
        y0, y1 = int(max(0, top[1] - .25 * face_h)), int(min(H, lm[8][1] + 1.3 * face_h + abs(d)))
        if x1 - x0 < 4 or y1 - y0 < 4: return img, None
        X, Y = np.meshgrid(np.arange(x0, x1, dtype=np.float32), np.arange(y0, y1, dtype=np.float32))
        S = (X - top[0]) * u[0] + (Y - top[1]) * u[1]; Q = np.abs((X - mc[0]) * p[0] + (Y - mc[1]) * p[1])
        ss = lambda t: (lambda c: c * c * (3 - 2 * c))(np.clip(t, 0, 1))
        ws = np.where(S < s_chin, ss(S / s_low), 1 - ss((S - s_chin) / (1.0 * face_h)))
        ws[S <= 0] = 0
        D = d * ws * (1 - ss((Q - half * .85) / (.4 * face_h)))
        out = img.copy()
        out[y0:y1, x0:x1] = cv2.remap(img, (X - D * u[0]).astype(np.float32), (Y - D * u[1]).astype(np.float32),
                                      cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        changed = np.any(out[y0:y1, x0:x1] != img[y0:y1, x0:x1], axis=2)
        return out, (x0, y0, changed)

    def _chin_shift(self, item, M, e):
        """How far the asset's chin sits below the frame's chin, along the face's down axis."""
        if item['kind'] != 'crop' or not e.get('lm') or len(item.get('poly', [])) < 7: return 0.0
        lm = np.array(e['lm']); u = (lm[8] - lm[27]) / (np.linalg.norm(lm[8] - lm[27]) + 1e-6)
        chin_a = M[:2] @ np.array([*item['poly'][6], 1.0])     # poly[6] is landmark 8, the chin
        return float(np.dot(chin_a - lm[8], u))

    # ---- one frame ----
    def shape_at(self, f):
        return V.blend_at(self.keys, f, self.settings['transition_frames'])

    def render(self, img, f):
        """-> (frame, (x0, y0, alpha) or None, status)"""
        e = self.entries[f] if f < len(self.entries) else {'ok': False, 'why': 'beyond the tracked frames'}
        if not e.get('ok'): return img, None, 'kept: ' + (e.get('why') or 'not tracked')
        prev, cur, w = self.shape_at(f)
        if cur == 'ORIG': return img, None, 'kept: marked original'
        layers = []
        for v, weight in ((cur, w), (prev, 1 - w)):
            if v is None or weight <= 0 or v == 'ORIG': continue
            got, why = self._pick_locked(v, e, f)
            if got is None:
                if v == cur: return img, None, 'kept: ' + why
                continue
            layers.append((got[0], got[1], weight))
        H, W = img.shape[:2]
        mats = [(it, sv, wt, self._matrix(it, e, sv)) for it, sv, wt in layers]
        tot = sum(wt for _, _, wt, _ in mats) or 1
        d = sum(self._chin_shift(it, M, e) * wt for it, _, wt, M in mats) / tot
        lim = self.settings.get('max_jaw_shift', .45) * e['eye']
        d = float(np.clip(d, -lim, lim))
        base, jaw = self.jaw_warp(img, e, d)
        boxes = [self._bbox(M, self._load(it).shape[1], self._load(it).shape[0], W, H) for it, _, _, M in mats]
        box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
        x0, y0, x1, y1 = box
        if x1 - x0 < 4 or y1 - y0 < 4: return img, None, 'kept: mouth outside the frame'
        rgb = np.zeros((y1 - y0, x1 - x0, 3), np.float32); alpha = np.zeros((y1 - y0, x1 - x0), np.float32)
        for it, sv, wt, M in mats:
            r, a = self._warp(it, M, box, e)
            rgb += r * wt; alpha = np.maximum(alpha, a)
        rgb /= tot
        region = base[y0:y1, x0:x1].astype(np.float32) / 255
        cm = self.settings.get('color_match', 0)
        if cm > 0:
            ring = (alpha > .05) & (alpha < .7)
            if ring.sum() > 50:
                la, lb = cv2.cvtColor(rgb, cv2.COLOR_BGR2Lab), cv2.cvtColor(region, cv2.COLOR_BGR2Lab)
                la += (lb[ring].mean(0) - la[ring].mean(0)) * cm
                rgb = np.clip(cv2.cvtColor(la, cv2.COLOR_Lab2BGR), 0, 1)
        a3 = alpha[..., None]
        mixed = np.round((region * (1 - a3) + rgb * a3) * 255).astype(np.uint8)
        out = base.copy()
        out[y0:y1, x0:x1] = np.where(a3 > 0, mixed, base[y0:y1, x0:x1])
        # one mask for the quality check: pasted pixels and pixels the jaw moved
        if jaw is not None:
            jx, jy, ch = jaw
            X0, Y0, X1, Y1 = min(x0, jx), min(y0, jy), max(x1, jx + ch.shape[1]), max(y1, jy + ch.shape[0])
            m = np.zeros((Y1 - Y0, X1 - X0), np.float32)
            m[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = alpha
            m[jy - Y0:jy - Y0 + ch.shape[0], jx - X0:jx - X0 + ch.shape[1]] = np.maximum(
                m[jy - Y0:jy - Y0 + ch.shape[0], jx - X0:jx - X0 + ch.shape[1]], ch.astype(np.float32))
            x0, y0, alpha = X0, Y0, m
        label = cur if not prev else f'{prev}>{cur}'
        return out, (x0, y0, alpha), f'applied: {label}'
