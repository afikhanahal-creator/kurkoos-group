"""Original score for the מס שבח reel: a quick, confident corporate groove made only of tones (no noise, no samples).
Sections (sped-up VO time): GROOVE 0..STOP, a dead stop and a low boom on "מס שבח"; from BACK the groove explains;
CLOCK (the dates): a kick on every beat and a tick-tock woodblock; BRIGHT (the exemption); TENSE (the biggest mistake):
a low minor pulse; BUILD (check in advance) rising to the PEAK on "קבוצת קורקוס", a warm chord under the end card.
python3 music.py -> out/r/music.wav (mono, 48 kHz, DUR s)"""
import numpy as np, wave, json
SR = 48000
T = json.load(open('music_times.json'))
DUR, STOP, BACK, CLOCK, CLOCK_END, TENSE, BUILD, PEAK, END = (T[k] for k in ('DUR', 'STOP', 'BACK', 'CLOCK', 'CLOCK_END', 'TENSE', 'BUILD', 'PEAK', 'END'))
n = int(DUR * SR); out = np.zeros(n)
BPM = 120; B = 60 / BPM
def put(sig, at, g=1.0):
    i = int(at * SR)
    if i >= n or i + len(sig) <= 0: return
    a = max(0, -i); sig = sig[a:]; i = max(0, i); m = min(len(sig), n - i); out[i:i + m] += g * sig[:m]
def kick(d=.32):
    k = np.arange(int(d * SR)) / SR; fr = 48 * (1 + 2.5 * np.exp(-k / .03)); ph = 2 * np.pi * np.cumsum(fr) / SR
    return np.sin(ph) * np.exp(-k / .11) * np.minimum(1, k / .002)
def block(f=1150, d=.05):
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
# B minor -> confident: Bm  G  D  A
PROG = [(35, [62, 66, 71]), (31, [62, 67, 71]), (38, [62, 66, 69]), (33, [61, 64, 69])]
def groove(t0, t1, g=1.0, light=False):
    t = t0; i = 0
    while t < t1 - .01:
        bar = int(i // 8) % 4; root, ch = PROG[bar]
        if i % 2 == 0 and not (light and i % 4 == 2): put(kick(), t, .9 * g)
        if i % 2 == 1: put(block(1150 if i % 4 == 1 else 1380), t, .2 * g)
        if i % 2 == 0: put(tone(root, .45, .18, 3), t, .5 * g)
        if i % 4 in (1, 3) and not light: put(sum(tone(m, .3, .12, 5) for m in ch) / 3, t, .33 * g)
        if light and i % 8 == 0: put(sum(tone(m, 1.6, .7, 4) for m in ch) / 3, t, .3 * g)
        t += B / 2; i += 1
def boom(d=.9):
    k = np.arange(int(d * SR)) / SR; f = 70 - 32 * (k / d) ** .5
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) + .4 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * np.exp(-k / .22)
groove(0, STOP)
put(boom(), STOP, 1.2)
groove(BACK, CLOCK, .85)
i0 = int(BACK * SR); i1 = int((BACK + .6) * SR); out[i0:i1] *= np.linspace(0, 1, i1 - i0) ** 1.5
# CLOCK: kick on the beat, tick-tock woodblock on every half beat, a held pad that turns minor
t = CLOCK; i = 0
while t < CLOCK_END - .05:
    if i % 2 == 0: put(kick(), t, .55)
    put(block(1700 if i % 2 else 1250, .04), t, .26); t += B / 2; i += 1
put(pad([50, 54, 57], CLOCK_END - CLOCK + .4, .6), CLOCK, .22)
groove(CLOCK_END + .1, TENSE, .8, light=True)
# TENSE: low minor pulse, no chords
t = TENSE; i = 0
while t < BUILD - .05:
    put(kick(), t, .55); put(tone(35 if (i // 4) % 2 == 0 else 34, .4, .2, 3), t, .45); t += B; i += 1
put(pad([47, 50, 54], BUILD - TENSE + .3, .5), TENSE, .25)
# BUILD: the groove doubles, a rising tone and a quickening woodblock to the PEAK
groove(BUILD, PEAK, 1.0)
k = np.arange(int((PEAK - BUILD) * SR)) / SR
rise = sum(np.sin(2 * np.pi * (220 * 2 ** (k / (PEAK - BUILD))) * h * k) / h ** 2 for h in range(1, 4)) * (k / (PEAK - BUILD)) ** 2
put(rise, BUILD, .16)
t = BUILD; step = B / 2
while t < PEAK - .05: put(block(1500), t, .13); t += step; step = max(B / 8, step * .9)
put(boom(1.1), PEAK, 1.1); put(pad([47, 54, 59, 62, 66, 71], DUR - PEAK, .05), PEAK, .5)
groove(PEAK + B * 2, END + .6, .6, light=True)
fo = np.ones(n); f = int(1.4 * SR); fo[-f:] = np.linspace(1, 0, f); out *= fo
out = out / np.abs(out).max() * .7
w = wave.open('out/r/music.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype(np.int16).tobytes()); w.close()
print('music', DUR)
