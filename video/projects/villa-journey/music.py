"""Premium architectural bed for the villa film: soft piano arpeggios, a warm string pad, a low cello line.
Original, pure tones only (no noise, no whoosh), quiet under the voice. Swells at the earthworks (19.6 s)
and the villa (45 s), resolves on the logo (55.5 s). python3 music.py -> out/music.wav"""
import os, wave, numpy as np
SR = 48000; D = 62.0; BPM = 84; B = 60 / BPM
n = int(SR * D); L = np.zeros(n); R = np.zeros(n)
f = lambda m: 440 * 2 ** ((m - 69) / 12)
def add(sig, at, g, pan=0.0):
    i = int(at * SR)
    if i >= n: return
    j = min(n, i + len(sig)); s = sig[:j - i] * g
    L[i:j] += s * (1 - max(0, pan)); R[i:j] += s * (1 + min(0, pan))
def piano(m, d=2.2):
    k = np.arange(int(SR * d)) / SR
    s = sum(np.sin(2*np.pi*f(m)*h*k*(1+.0004*h*h)) * np.exp(-k*(1.2+h*.9)) / h**1.4 for h in range(1, 6))
    return s * np.minimum(1, k/.004)
def pad(ms, d):
    k = np.arange(int(SR * d)) / SR
    s = 0
    for m in ms:
        for det in (-.07, 0, .07):
            ph = 2*np.pi*f(m+det)*k
            s = s + np.sin(ph) + .25*np.sin(2*ph) + .1*np.sin(3*ph)
    env = np.minimum(1, k/1.2) * np.minimum(1, np.maximum(0, d-k)/1.2)
    return s * env / (3*len(ms))
def cello(m, d):
    k = np.arange(int(SR * d)) / SR
    vib = .08*np.minimum(1, k/.6)*np.sin(2*np.pi*5*k)
    ph = 2*np.pi*np.cumsum(f(m)*2**(vib/12))/SR
    s = np.sin(ph) + .45*np.sin(2*ph) + .25*np.sin(3*ph) + .12*np.sin(4*ph)
    return s * np.minimum(1, k/.5) * np.minimum(1, np.maximum(0, d-k)/.6)
# D major: D - Bm - G - A ; later G - A - Bm - G ; end D
prog = [(50, [62, 66, 69]), (47, [59, 62, 66]), (43, [62, 67, 71]), (45, [61, 64, 69])]
prog2 = [(43, [62, 67, 71]), (45, [61, 64, 69]), (47, [59, 62, 66]), (43, [62, 67, 71])]
bar = 4 * B; END = 55.5
t = 0.0; b = 0
def level(t):              # overall dynamic curve: gentle, lift at earthworks and villa
    g = .55
    g += .25 * np.clip((t - 17.5) / 2.5, 0, 1)
    g += .2 * np.clip((t - 42.5) / 3, 0, 1)
    return g
while t < END - .1:
    root, ch = (prog if t < 40 or t > 52 else prog2)[b % 4]
    g = level(t)
    d = min(bar, END - t) + 1.2
    add(pad(ch, d), t, .10 * g, -.15)
    if t > 17: add(cello(root, d - .3), t, .09 * g, .1)
    arp = [ch[0], ch[1], ch[2], ch[1] + 12 if t > 17 else ch[1], ch[2], ch[1], ch[0] + 12, ch[2]]
    for i, m in enumerate(arp):
        at = t + i * B / 2
        if at < END - .05: add(piano(m + 12 if i in (3, 6) else m), at, .055 * g, .25 if i % 2 else -.05)
    t += bar; b += 1
# resolve on the logo
add(pad([62, 66, 69, 74], D - END), END, .16, 0)
add(cello(38, D - END - .3), END, .14, .1)
for i, m in enumerate([74, 78, 81, 86]): add(piano(m, 3.5), END + i * .18, .06)
mix = np.stack([L, R], 1)
fade = np.ones(n); fade[:int(.8*SR)] = np.linspace(0, 1, int(.8*SR)); k0 = int((D - 2.5)*SR); fade[k0:] = np.linspace(1, 0, n-k0)**2
mix *= fade[:, None]; mix /= np.abs(mix).max() / .5
os.makedirs('out', exist_ok=True)
with wave.open('out/music.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes())
print('out/music.wav', D)
