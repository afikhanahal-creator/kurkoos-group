"""Kurkoos "מס שבח" soundscape, in the sped-up voice-over's time (the cover adds LEAD seconds in front).
bed  = the room tone Canva generated with each clip, laid under its shot (ducked under the voice in mix.sh)
sfx  = the brief's effects (binder, cash, whoosh, boom, click, stamp, clock, check, impact), every one made of tones,
       none of noise (house rule: no hiss, no static, ever).
python3 sound.py -> out/r/bed.wav and out/r/sfx.wav (stereo, 48 kHz, LEAD + D seconds)"""
import subprocess, wave, json, numpy as np
SR = 48000; D = 49.4; LEAD = .6; n = int(SR * (D + LEAD))
BED = np.zeros((n, 2)); FX = np.zeros((n, 2))
W = json.load(open('vo/words_fast.json')); w = lambda i: W[i]['s']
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

# ---------- bed: each shot's own clip sound (room tone, the binder, taps) ----------
SHOTS = [l.split() for l in open('lipsync_shots.sh') if l.startswith('one ')]
for _, name, part, a, b, t0, t1, *rest in SHOTS:
    p = int(part[-1]); a, t0, t1 = float(a), float(t0), float(t1)
    x = P[p][int(a * SR):int((a + t1 - t0 + .12) * SR)]
    put(x, t0 - .04, .5, fade=.08, to=BED)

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

def cash():   # a register "ka-ching": a click, then two bright bell notes
    out = np.zeros(int(.9 * SR)); c = click(2400, .02); out[:len(c)] += c * .6
    for i, f in enumerate((1975.5, 2637)):
        k = tt(.8); b = (np.sin(2 * np.pi * f * k) + .35 * np.sin(2 * np.pi * f * 2.76 * k)) * np.exp(-k / .22)
        a = int((.05 + i * .09) * SR); out[a:a + len(b)] += b[:len(out) - a] * .35
    return out
def beep2(f1=1320, f2=990):   # a short two-tone alarm
    out = np.zeros(int(.36 * SR))
    for i, f in enumerate((f1, f2, f1)):
        k = tt(.09); b = np.sin(2 * np.pi * f * k) * np.sin(np.pi * k / .09) * .45; a = int(i * .12 * SR); out[a:a + len(b)] += b
    return out

# scene 1: the profit and who else wants it
put(whoosh(.3), -.08, .5); put(thump(90, 55, .2), .05, .5)                       # the binder held up
put(whoosh(.22, up=False), .55, .45)
put(whoosh(.24), 2.72, .55)                                                          # whip into the money gesture
put(cash(), w(7) + .2, .7)                                                           # the profit bar fills: ka-ching
put(pop(700, .07), w(11), .45)                                                       # "חלק": the slice is marked
put(whoosh(.2, up=False), w(13), .45)                                                # the slice breaks off
put(stamp(), w(14) + .04, .9); put(boom(.8), w(14) + .04, .75)                      # מס שבח! (the stamp on the document)
# scene 2: not the whole price
put(whoosh(.26, up=False), 6.52, .5)
put(pop(900, .07), w(23) - .05, .45); put(stamp(), w(25) + .35, .6)                # the price tag, then "לא"
for i in range(5): put(tick(1800 + 120 * i), w(26) + .05 + i * .08, .35)          # the numbers roll as the bars grow
put(pop(1000, .06), w(28), .4)                                                       # the gain bracket
for at in (w(35), w(39), w(40), w(42)): put(click(), at, .6); put(stamp(), at + .02, .45)   # one click per expense
# scene 3: two dates
put(whoosh(.24), 16.7, .5); put(boom(.45), w(43), .35)                              # ועכשיו שימו לב
for i in range(6): put(tick(2100 if i % 2 else 1600), w(44) + i * .25, .45)        # tick-tock
put(whoosh(.22), 18.22, .45)
for i in range(3): put(click(2600, .02), w(47) - .02 + i * .07, .55)               # three quick taps on 30
put(glide(500, 1100, .12) * np.exp(-tt(.12) / .05), w(52), .3)                       # the report card
for i in range(3): put(click(2600, .02), w(66) - .02 + i * .07, .55)               # three quick taps on 60
put(beep2(), w(66) + .3, .4)                                                         # a short alarm
put(whoosh(.3), w(70) - .2, .45); put(pop(800, .07), w(70), .4)                    # the timeline from the signing day
# scene 4: perhaps an exemption
put(whoosh(.22, up=False), 29.32, .5); put(pop(950, .08), w(79), .5)              # דירה יחידה?
put(stamp(), w(84), .8)                                                              # פטור?
put(whoosh(.2), w(85) - .1, .4)
for i, at in enumerate((w(90), w(96), w(100))): put(whoosh(.16), at - .12, .3); put(pop(880 + 110 * i, .07), at, .5); put(click(2200), at + .03, .4)
# scene 5: the mistake, and the advice
put(whoosh(.26), 38.87, .5); put(boom(.5), w(102), .4)
put(sad(.7), w(109) + .1, .45)                                                       # ✗ after signing
put(thump(110, 55, .22), 42.75, .7); put(click(1500), 42.75, .4)                     # the binder shuts
put(chime((1318.5, 1760)), w(112), .45)                                              # ✓ in advance
put(cash(), w(115), .45)                                                             # what stays in your pocket
# scene 6: the brand
put(chime((1568, 1975.5, 2349.3, 3136)), w(118), .45); put(boom(1.0), 46.15, .6)    # the logo: impact

def write(name, X, g):
    w = wave.open(f'out/r/{name}.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(np.clip(X * g * 32767, -32767, 32767).astype(np.int16).tobytes()); w.close()
fo = np.interp(np.arange(n) / SR - LEAD, [-LEAD, D - 1.2, D], [1, 1, 0])[:, None]
BED *= fo; FX *= fo
write('bed', BED, .5 / max(1e-9, np.abs(BED).max())); write('sfx', FX, .6 / np.abs(FX).max())
print('ok', round(np.abs(BED).max(), 2), round(np.abs(FX).max(), 2))
