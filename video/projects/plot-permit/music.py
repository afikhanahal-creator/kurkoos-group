"""Original score for the plot-permit reel: a quick, confident groove made only of tones (no noise, no samples).
Sections (VO time): GROOVE 0..STOP (kick, bass, plucked chords, woodblock); a dead stop with the record scratch at STOP;
from BACK a lighter pulse that drives the steps; TENSE over "every mistake costs"; BUILD under the time-lapse, PEAK at the villa,
and a warm final chord under the end card. python3 music.py -> out/r/music.wav (mono, 48 kHz, DUR s)"""
import numpy as np, wave, json
SR = 48000
T = json.load(open('music_times.json'))
DUR, STOP, BACK, TENSE, TENSE_END, BUILD, PEAK, END = (T[k] for k in ('DUR', 'STOP', 'BACK', 'TENSE', 'TENSE_END', 'BUILD', 'PEAK', 'END'))
n = int(DUR * SR); out = np.zeros(n)
BPM = 116; B = 60 / BPM
def put(sig, at, g=1.0):
    i = int(at * SR)
    if i >= n or i + len(sig) <= 0: return
    a = max(0, -i); sig = sig[a:]; i = max(0, i); m = min(len(sig), n - i); out[i:i + m] += g * sig[:m]
def kick(d=.32):
    k = np.arange(int(d * SR)) / SR; fr = 48 * (1 + 2.5 * np.exp(-k / .03)); ph = 2 * np.pi * np.cumsum(fr) / SR
    return np.sin(ph) * np.exp(-k / .11) * np.minimum(1, k / .002)
def block(f=1150, d=.05):   # woodblock tick: pitched, short
    k = np.arange(int(d * SR)) / SR; return (np.sin(2 * np.pi * f * k) + .4 * np.sin(2 * np.pi * f * 2.4 * k)) * np.exp(-k / .012)
def tone(m, d, dec=.35, harm=4, att=.004):
    k = np.arange(int(d * SR)) / SR; f = 440 * 2 ** ((m - 69) / 12)
    s = sum(np.sin(2 * np.pi * f * h * k + h) / h ** 1.4 for h in range(1, harm + 1))
    return s * np.exp(-k / dec) * np.minimum(1, k / att)
def pad(ms, d, att=.6):
    k = np.arange(int(d * SR)) / SR; s = 0
    for m in ms:
        for det in (-.06, .06):
            f = 440 * 2 ** ((m + det - 69) / 12); s = s + sum(np.sin(2 * np.pi * f * h * k + h) / h ** 2 for h in range(1, 5))
    return s / len(ms) * np.minimum(1, k / att) * np.minimum(1, (d - k) / .5)
# a bright progression in D major: D  Bm  G  A (bass roots, chord tones)
PROG = [(38, [62, 66, 69]), (35, [62, 66, 71]), (31, [62, 67, 71]), (33, [61, 64, 69])]
def groove(t0, t1, g=1.0, light=False):
    t = t0; i = 0
    while t < t1 - .01:
        bar = int(i // 8) % 4; root, ch = PROG[bar]
        if i % 2 == 0 and not (light and i % 4 == 2): put(kick(), t, .9 * g)
        if i % 2 == 1: put(block(1150 if i % 4 == 1 else 1380), t, .22 * g)
        if i % 2 == 0: put(tone(root, .45, .18, 3), t, .5 * g)
        if i % 4 in (1, 3) and not light: put(sum(tone(m, .3, .12, 5) for m in ch) / 3, t, .35 * g)
        if light and i % 8 == 0: put(sum(tone(m, 1.6, .7, 4) for m in ch) / 3, t, .3 * g)
        t += B / 2; i += 1
groove(0, STOP)
groove(BACK, TENSE, .85, light=True)
i0 = int(BACK * SR); i1 = int((BACK + .7) * SR); out[i0:i1] *= np.linspace(0, 1, i1 - i0) ** 1.5   # eases back in under "כי"
# TENSE: a low minor pulse, kick on every beat, no chords
t = TENSE; i = 0
while t < TENSE_END - .05:
    put(kick(), t, .6); put(tone(35 if (i // 4) % 2 == 0 else 34, .4, .2, 3), t, .45); t += B; i += 1
put(pad([47, 50, 54], TENSE_END - TENSE + .3, .8), TENSE, .25)
groove(TENSE_END, BUILD, .9)
# BUILD: the groove doubles, a rising pad and a quickening woodblock up to the PEAK
groove(BUILD, PEAK, 1.0)
k = np.arange(int((PEAK - BUILD) * SR)) / SR
rise = sum(np.sin(2 * np.pi * (220 * 2 ** (k / (PEAK - BUILD))) * h * k) / h ** 2 for h in range(1, 4)) * (k / (PEAK - BUILD)) ** 2
put(rise, BUILD, .18)
t = BUILD; step = B / 2
while t < PEAK - .05: put(block(1500), t, .14); t += step; step = max(B / 8, step * .93)
# PEAK: a big open D chord with a deep kick, then the groove carries on, lighter, to the end card
put(kick(.8), PEAK, 1.3); put(pad([50, 57, 62, 66, 69, 74], END - PEAK + .5, .05), PEAK, .45)
groove(PEAK + B * 2, END, .75, light=True)
put(kick(.8), END, 1.0); put(pad([50, 57, 62, 66, 69, 74], DUR - END, .1) * np.linspace(1, 0, int((DUR - END) * SR)) ** .7, END, .5)
fo = np.ones(n); f = int(1.0 * SR); fo[-f:] = np.linspace(1, 0, f); out *= fo
out = out / np.abs(out).max() * .7
w = wave.open('out/r/music.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype(np.int16).tobytes()); w.close()
print('music', DUR)
