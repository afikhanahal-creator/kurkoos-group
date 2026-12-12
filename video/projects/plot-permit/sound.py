"""Kurkoos "קניתי מגרש" soundscape, in the sped-up voice-over's time (the cover adds LEAD seconds in front).
bed  = the ambience Canva generated with each clip, laid under its shot at normal speed (ducked under the voice in mix.sh)
sfx  = the brief's effects, every one made of tones, none of noise (house rule: no hiss, no static, ever):
       whooshes are fast gliding sine clusters, pops are pitched blips, the record scratch is a bent harmonic tone,
       stamps and impacts are low sine thumps, the engine is a slow sub harmonic stack, water is rising sine bloops.
python3 sound.py -> out/r/bed.wav and out/r/sfx.wav (stereo, 48 kHz, LEAD + D seconds)"""
import subprocess, wave, numpy as np
SR = 48000; D = 51.0; LEAD = .6; n = int(SR * (D + LEAD))
BED = np.zeros((n, 2)); FX = np.zeros((n, 2))
rng = np.random.default_rng(7)
def load(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
P = {i: load(f'media/ai/part{i}.mp4') for i in range(1, 5)}
def put(sig, at, g=1.0, fade=.01, to=None, pan=0.0):
    to = FX if to is None else to
    if sig.ndim == 1: sig = np.stack([sig * (1 - max(0, pan)), sig * (1 + min(0, pan))], 1)
    i = int((at + LEAD) * SR); sig = sig[:max(0, n - i)].copy(); m = len(sig)
    if m == 0 or i < 0: return
    f = min(int(fade * SR), m // 2); r = np.ones(m)
    if f: r[:f] = np.linspace(0, 1, f); r[-f:] = np.minimum(r[-f:], np.linspace(1, 0, f))
    to[i:i + m] += sig * (r * g)[:, None]

# ---------- bed: each shot's own clip sound ----------
SHOTS = [(0, 2.4, 1, .10), (2.4, 4.35, 1, 2.95), (4.35, 7.7, 1, 6.05), (7.7, 9.3, 1, 9.25), (9.3, 11.4, 1, 12.25),
         (11.4, 13.4, 2, .6), (13.4, 17.3, 2, 2.6), (17.3, 19.45, 2, 5.95), (19.45, 21.45, 2, 8.6), (21.45, 25.9, 2, 10.8),
         (25.9, 28.6, 3, .1), (28.6, 30.55, 3, 2.8), (30.55, 33.2, 3, 5.1), (33.2, 35.6, 3, 8.3), (35.6, 37.7, 3, 12.4),
         (37.7, 42.44, 4, .3), (42.44, 44.7, 4, 10.8), (44.7, 47.2, 4, 12.45)]
for t0, t1, p, a in SHOTS:
    x = P[p][int(a * SR):int((a + t1 - t0 + .12) * SR)]
    put(x, t0 - .04, .55, fade=.08, to=BED)

# ---------- tonal effects ----------
def tt(d): return np.arange(int(d * SR)) / SR
def glide(f0, f1, d, shape=2.0):
    k = tt(d); f = f0 + (f1 - f0) * (k / d) ** shape
    return np.sin(2 * np.pi * np.cumsum(f) / SR)
def whoosh(d=.32, up=True, g=1.0):   # a swish made of five detuned gliding sines under a bell envelope
    k = tt(d); s = 0
    for j, m in enumerate((1, 1.5, 2.01, 2.97, 4.02)):
        f0, f1 = (180 * m, 900 * m) if up else (900 * m, 180 * m)
        s = s + glide(f0, f1, d, 1.4) / (1 + j * .8)
    return g * s * np.sin(np.pi * k / d) ** 2.2 * .35
def pop(f=880, d=.07):
    k = tt(d); return glide(f * 1.6, f, d, .5) * np.exp(-k / .018)
def click(f=2600, d=.02):
    k = tt(d); return (np.sin(2 * np.pi * f * k) + .5 * np.sin(2 * np.pi * f * 1.47 * k)) * np.exp(-k / .004)
def thump(f0=95, f1=48, d=.22):
    k = tt(d); return glide(f0, f1, d, .4) * np.exp(-k / .07)
def stamp():
    return np.concatenate([thump(120, 60, .18) * .9 + np.pad(click(1800, .02), (0, int(.16 * SR))) * .5])
def scratch(d=.38):   # record scratch: a bright harmonic tone bent down, up, down
    k = tt(d); f = 520 + 340 * np.sin(2 * np.pi * 5.2 * k) * np.exp(-k / .25) - 260 * k / d
    ph = 2 * np.pi * np.cumsum(f) / SR
    return sum(np.sin(h * ph) / h for h in (1, 2, 3, 4, 5)) * np.minimum(1, k / .01) * np.exp(-k / .2) * .7
def glitch():   # a frozen computer: four gated square-ish beeps
    out = np.zeros(int(.3 * SR))
    for i, f in enumerate((1250, 1660, 1250, 940)):
        k = tt(.05); b = sum(np.sin(2 * np.pi * f * h * k) / h for h in (1, 3, 5)) * .5
        a = int(i * .07 * SR); out[a:a + len(b)] += b
    return out
def engine(d, rpm0=26, rpm1=40):   # diesel idle rising: a low harmonic stack with a firing pulse
    k = tt(d); f = rpm0 + (rpm1 - rpm0) * np.minimum(1, k / (d * .6)); ph = 2 * np.pi * np.cumsum(f) / SR
    s = sum(np.sin(h * ph + h) / h ** .8 for h in (1, 2, 3, 4, 6, 8))
    return s * (.75 + .25 * np.sin(ph * .5)) * np.minimum(1, k / .25) * .28
def squeal(d=.45):
    k = tt(d); return np.sin(2 * np.pi * (2300 + 60 * np.sin(2 * np.pi * 9 * k)) * k) * np.sin(np.pi * k / d) * .18
def boom(d=.9):
    k = tt(d); return (glide(70, 38, d, .5) + .4 * glide(140, 76, d, .5)) * np.exp(-k / .22)
def tick(f=2100):
    k = tt(.03); return np.sin(2 * np.pi * f * k) * np.exp(-k / .006) * .6
def sad(d=.9):   # a deflated "wah-wah": a vibrato tone sliding down
    k = tt(d); f = 330 - 120 * (k / d) + 9 * np.sin(2 * np.pi * 6 * k); ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) + .45 * np.sin(2 * ph) + .2 * np.sin(3 * ph)) * np.minimum(1, k / .03) * np.exp(-k / .5) * .35
def clank(f=1150):   # metallic construction hit: inharmonic partials
    k = tt(.25); return sum(np.sin(2 * np.pi * f * m * k) * np.exp(-k / (.08 / m ** .5)) / m for m in (1, 2.76, 5.4)) * .4
def bloop(f=320):
    k = tt(.09); return glide(f, f * 2.4, .09, 1.2) * np.sin(np.pi * k / .09) * .4
def chime(notes=(1174.7, 1568, 1760, 2349.3), gap=.07):
    out = np.zeros(int((gap * len(notes) + 1.2) * SR))
    for i, f in enumerate(notes):
        k = tt(1.1); b = (np.sin(2 * np.pi * f * k) + .3 * np.sin(2 * np.pi * f * 2.01 * k)) * np.exp(-k / .35)
        a = int(i * gap * SR); out[a:a + len(b)] += b * .22
    return out

# scene 1: the dream runs ahead
put(whoosh(.36), -.05, .8)
for at in (1.76, 2.64, 3.64): put(pop(820 + 120 * (at > 2)), at, .55, pan=.2)        # מגרש / תוכניות / אדריכל
put(click(), 2.45, .5); put(click(1700), 2.5, .4)                                    # the binder clicks open
put(whoosh(.28), 4.25, .6); put(chime((880, 1174.7, 1318.5, 1760)), 4.6, .7)       # the pool draws itself on the soil
put(whoosh(.26, up=False), 7.6, .55); put(engine(1.75, 22, 34), 7.75, .5)            # ready to build: the engine starts
# scene 2: the question that stops everything
put(scratch(), 9.32, .9)                                                              # "אבל" (the music stops here)
put(pop(1100, .06), 10.45, .5)                                                        # Shlomi's finger goes up
put(whoosh(.18), 11.32, .5); put(glitch(), 12.12, .45)                                # the client freezes on "אסור"
# scene 3: what really happens before the tractor
put(whoosh(.3), 13.05, .25); put(click(), 14.27, .55); put(click(1500), 14.31, .4)      # the Kurkoos binder opens
for at in (17.34, 18.68, 19.5, 21.48, 22.92, 23.6, 24.08): put(stamp(), at, .75)    # one stamp per step
put(thump(80, 50, .2), 24.52, .45)                                                    # the clerk's stamp in the picture
for at in (24.64, 25.06): put(thump(110, 60, .16), at, .5)                            # לתחילת / העבודה
# the cost of a mistake
put(whoosh(.26, up=False), 25.82, .55)
for i in range(8): put(tick(2100 if i % 2 else 1600), 26.05 + i * .25, .5)            # his watch: tick-tock … בזמן
put(pop(600, .09), 28.0, .45); put(sad(.75), 28.95, .4)                                   # an empty wallet, ובעוגמת נפש
# scene 4: no jumping straight to building
put(whoosh(.28), 30.47, .55); put(engine(2.7, 24, 44), 30.6, .5)                     # the excavator rolls in
put(squeal(), 33.35, .9); put(boom(), 33.7, .85)                                      # Shlomi's palm: brake, boom
put(pop(700, .08), 36.57, .45)                                                        # the handshake
# scene 5: from the vision to a real house
for at in (37.7, 39.02, 40.6): put(boom(.55), at, .55); put(whoosh(.22), at - .1, .4)
for i, at in enumerate(np.arange(37.85, 41.4, .3)): put(clank(1000 + 260 * (i % 3)), at + rng.uniform(-.03, .03), .32, pan=(-.3, .3)[i % 2])
for i, at in enumerate(np.arange(41.65, 42.35, .1)): put(bloop(300 + 60 * (i % 4)), at, .28)   # the pool fills
put(whoosh(.45), 42.0, .45); put(chime((1174.7, 1480, 1760, 2349.3)), 42.5, .3)       # the villa at dusk
put(whoosh(.3), 44.45, .3)
# scene 6: the brand
put(chime((1568, 1975.5, 2349.3, 3136)), 46.95, .5)

def write(name, X, g):
    w = wave.open(f'out/r/{name}.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(np.clip(X * g * 32767, -32767, 32767).astype(np.int16).tobytes()); w.close()
fo = np.interp(np.arange(n) / SR - LEAD, [-LEAD, D - 1.2, D], [1, 1, 0])[:, None]
BED *= fo; FX *= fo
write('bed', BED, .5 / max(1e-9, np.abs(BED).max())); write('sfx', FX, .6 / np.abs(FX).max())
print('ok', round(np.abs(BED).max(), 2), round(np.abs(FX).max(), 2))
