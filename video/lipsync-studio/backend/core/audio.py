"""Voice analysis per video frame: loudness, speech and silence, voicing, sibilance, vowel formants.

Nothing here assumes English. Mouth shapes come from the sound itself:
  silence -> REST, a short drop of energy inside speech -> MBP (lips closed for ב/מ/פ),
  hiss (high zero crossings, high spectral centroid) -> SZ (ס/ש/צ/ז),
  voiced sound -> a vowel shape from the first two formants: open -> AA, front -> EE, back -> OO/WQ.
Hebrew has five vowels (a, e, i, o, u), so this covers the language's vowel space.
"""
import librosa
import numpy as np

SR = 16000


def load(path, offset_ms=0):
    y, _ = librosa.load(str(path), sr=SR, mono=True)
    if offset_ms > 0:
        y = np.concatenate([np.zeros(int(SR * offset_ms / 1000), np.float32), y])
    elif offset_ms < 0:
        y = y[int(SR * -offset_ms / 1000):]
    return y


def _formants(seg):
    """F1, F2 by LPC root finding (Hz); None when nothing plausible."""
    if len(seg) < 200 or np.max(np.abs(seg)) < 1e-4: return None, None
    x = librosa.resample(seg.astype(np.float32), orig_sr=SR, target_sr=11025)
    x = np.append(x[0], x[1:] - .63 * x[:-1]) * np.hamming(len(x))
    try:
        a = librosa.lpc(x, order=12)
    except Exception:
        return None, None
    r = [z for z in np.roots(a) if np.imag(z) >= 0.01]
    f = np.arctan2(np.imag(r), np.real(r)) * 11025 / (2 * np.pi)
    bw = -0.5 * 11025 / (2 * np.pi) * np.log(np.abs(r))
    f = sorted(fr for fr, b in zip(f, bw) if fr > 180 and b < 500)
    if len(f) < 2: return None, None
    return float(f[0]), float(f[1])


def analyze(y, fps, n_frames, lead_frames=1):
    """One row per video frame. `lead_frames` shifts the analysis so the mouth moves slightly before the sound."""
    hop = SR / fps; win = int(max(.04, 1.5 / fps) * SR)
    rows = []
    for f in range(n_frames):
        c = int((f + .5 + lead_frames) * hop)
        seg = y[max(0, c - win // 2):max(0, c + win // 2)]
        if len(seg) < 32:
            rows.append({'rms': -90.0, 'zcr': 0.0, 'cent': 0.0, 'voiced': 0.0, 'f1': None, 'f2': None}); continue
        rms = 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9)
        zcr = float(np.mean(np.abs(np.diff(np.sign(seg))) > 0))
        spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))); fr = np.fft.rfftfreq(len(seg), 1 / SR)
        cent = float((spec * fr).sum() / (spec.sum() + 1e-9))
        ac = np.correlate(seg - seg.mean(), seg - seg.mean(), 'full')[len(seg) - 1:]
        lo, hi = int(SR / 500), int(SR / 70)
        voiced = float(ac[lo:hi].max() / (ac[0] + 1e-9)) if hi < len(ac) else 0.0
        f1, f2 = _formants(seg) if voiced > .3 else (None, None)
        rows.append({'rms': float(rms), 'zcr': zcr, 'cent': cent, 'voiced': voiced, 'f1': f1, 'f2': f2})
    return rows


def speech_mask(rows):
    r = np.array([x['rms'] for x in rows])
    if not len(r): return np.zeros(0, bool)
    floor = np.percentile(r, 10); top = np.percentile(r, 98)
    thr = max(floor + 12, top - 40)
    m = r > thr
    # hangover: bridge gaps of one or two frames, drop single-frame blips
    for i in range(1, len(m) - 2):
        if m[i - 1] and not m[i] and (m[i + 1] or m[i + 2]): m[i] = True
    for i in range(1, len(m) - 1):
        if m[i] and not m[i - 1] and not m[i + 1]: m[i] = False
    return m


def segments(mask, fps):
    out, start = [], None
    for i, v in enumerate(list(mask) + [False]):
        if v and start is None: start = i
        if not v and start is not None: out.append([start / fps, i / fps]); start = None
    return out


def acoustic_visemes(rows):
    """A mouth shape per frame from the sound alone."""
    n = len(rows); sp = speech_mask(rows)
    if not n: return []
    r = np.array([x['rms'] for x in rows]); zcr = np.array([x['zcr'] for x in rows])
    cent = np.array([x['cent'] for x in rows]); vo = np.array([x['voiced'] for x in rows])
    f1 = np.array([x['f1'] if x['f1'] else np.nan for x in rows]); f2 = np.array([x['f2'] if x['f2'] else np.nan for x in rows])
    # speaker-relative formant ranges (a screaming voice raises F1 for everything)
    ok = sp & ~np.isnan(f1)
    f1n = f2n = None
    if ok.sum() >= 5:
        a1, b1 = np.nanpercentile(f1[ok], [10, 90]); a2, b2 = np.nanpercentile(f2[ok], [10, 90])
        f1n = (f1 - a1) / (b1 - a1 + 1e-6); f2n = (f2 - a2) / (b2 - a2 + 1e-6)
    loud = (r - np.percentile(r[sp], 10)) / (np.percentile(r[sp], 95) - np.percentile(r[sp], 10) + 1e-6) if sp.any() else r * 0
    out = []
    for i in range(n):
        if not sp[i]: out.append('REST'); continue
        # a short energy dip between voiced frames: the lips close (ב, מ, פ)
        nb = r[max(0, i - 3):i + 4]
        if r[i] < nb.max() - 12 and r[i] <= nb.min() + 1 and 0 < i < n - 1 and sp[i - 1] and sp[i + 1]:
            out.append('MBP'); continue
        if vo[i] < .35 and (zcr[i] > .3 or cent[i] > 3200):
            out.append('SZ'); continue
        if f1n is None or np.isnan(f1n[i]):
            out.append('AA' if loud[i] > .45 else 'EE' if vo[i] > .35 else 'SZ'); continue
        if f1n[i] > .55 or loud[i] > .85: v = 'AA'
        elif f2n[i] > .6: v = 'EE'
        elif f2n[i] < .2: v = 'WQ' if loud[i] < .4 else 'OO'
        elif f2n[i] < .4: v = 'OO'
        else: v = 'AA' if f1n[i] > .35 else 'EE'
        out.append(v)
    return out
