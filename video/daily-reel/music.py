"""An original score for one daily reel, made only of tones (no noise, no samples, no transition sounds: house rules).
The key, tempo and chord order come from the article's slug, so two days in a row do not sound the same.
    from music import score;  score(slug, duration, end_at) -> mono float array at 48 kHz"""
import hashlib, numpy as np
SR = 48000
PROGS = [[(0, 'M'), (9, 'm'), (5, 'M'), (7, 'M')], [(0, 'M'), (7, 'M'), (9, 'm'), (5, 'M')], [(9, 'm'), (5, 'M'), (0, 'M'), (7, 'M')], [(0, 'M'), (5, 'M'), (9, 'm'), (7, 'M')]]
f = lambda m: 440 * 2 ** ((m - 69) / 12)
def tone(m, d, dec, harm=4, att=.005):
    k = np.arange(int(d * SR)) / SR
    return sum(np.sin(2 * np.pi * f(m) * h * k) / h ** 1.6 for h in range(1, harm + 1)) * np.exp(-k / dec) * np.minimum(1, k / att) * np.minimum(1, (d - k) / .02)
def pad(ms, d):
    k = np.arange(int(d * SR)) / SR
    s = sum(np.sin(2 * np.pi * f(m + x) * h * k) / h ** 2.2 for m in ms for x in (-.05, .05) for h in (1, 2, 3))
    return s / len(ms) * np.minimum(1, k / .5) * np.minimum(1, (d - k) / .5)
def kick(d=.3):
    k = np.arange(int(d * SR)) / SR; return np.sin(2 * np.pi * np.cumsum(48 * (1 + 2 * np.exp(-k / .03))) / SR) * np.exp(-k / .1) * np.minimum(1, k / .003) * np.minimum(1, (d - k) / .02)
def score(slug, dur, end_at):
    h = hashlib.sha256(slug.encode()).digest(); root = 50 + h[0] % 8; bpm = 96 + h[1] % 5 * 4; prog = PROGS[h[2] % 4]
    n = int(dur * SR); out = np.zeros(n); beat = 60 / bpm
    def put(s, at, g):
        i = int(at * SR); m = min(len(s), n - i)
        if m > 0: out[i:i + m] += g * s[:m]
    t, i = 0.0, 0
    while t < end_at - beat * .5:
        deg, q = prog[i // 4 % 4]; r = root + deg - (12 if deg > 6 else 0); ch = [r, r + (4 if q == 'M' else 3), r + 7]
        if i % 4 == 0: put(pad([c + 12 for c in ch], min(beat * 4 + .4, dur - t)), t, .16)
        if i % 2 == 0: put(kick(), t, .5)
        put(tone(r - 12, beat * .9, .22, 3), t, .42)
        for j, c in enumerate((ch[i % 3], ch[(i + 1) % 3])): put(tone(c + 12, .4, .14), t + j * beat / 2, .2)
        t += beat; i += 1
    put(kick(), end_at, .6); put(pad([root, root + 7, root + 12, root + 16, root + 19], dur - end_at), end_at, .4)
    k = int(.8 * SR); out[-k:] *= np.linspace(1, 0, k)
    return out / np.abs(out).max() * .7
