"""Tonal sound design for the concrete-testing reel -> out/sfx.wav (48 kHz stereo).
Owner's rule for this reel (2026-12-07): tonal sounds only. No site noise, no pour noise, no transition sounds,
nothing a noise check would read as hiss. Every sound sits on an action that is on screen.
python3 sfx.py"""
import os, json, wave
import numpy as np
SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
T = json.load(open(os.path.join(HERE, 'timing.json'), encoding='utf-8'))
D = T['duration']
W = {}
for i, w in enumerate(T['words']): W.setdefault(w['w'].strip('.,'), w['s'])
n = int(SR * D); L = np.zeros(n); R = np.zeros(n)

def add(sig, at, g, pan=0.0):
    i = int(at * SR); j = min(n, i + len(sig))
    if i < 0 or i >= n: return
    s = sig[:j - i] * g; L[i:j] += s * (1 - max(0, pan)); R[i:j] += s * (1 + min(0, pan))

def rumble(t0, t1, g):
    """The mixer's diesel: low harmonics with a slow firing pulse and the drum's swell; soft edges."""
    k = np.arange(int(SR * (t1 - t0))) / SR
    base = sum(a * np.sin(2 * np.pi * f * k + p) for f, a, p in ((41, 1, 0), (82, .55, 1.1), (123, .3, 2.3), (164, .12, .4)))
    fire = 1 + .18 * np.sin(2 * np.pi * 6.8 * k)          # cylinders
    drum = 1 + .12 * np.sin(2 * np.pi * .35 * k)          # the drum turning
    edge = np.minimum(1, k / .25) * np.minimum(1, (k[-1] - k) / .25)
    add(base * fire * drum * edge / 2, t0, g)

def ping(at, f0, g, decay=.18, pan=0.0):
    """A short metallic note: inharmonic partials, fast decay (steel cone, steel mould)."""
    k = np.arange(int(SR * decay * 5)) / SR
    s = sum(a * np.sin(2 * np.pi * f0 * r * k) * np.exp(-k / (decay / r ** .5)) for r, a in ((1, 1), (2.76, .45), (5.4, .2)))
    add(s * np.minimum(1, k / .002), at, g, pan)

def knock(at, g, pan=0.0):
    """A soft low knock: a cube set down on the board."""
    k = np.arange(int(SR * .25)) / SR
    s = np.sin(2 * np.pi * (180 + 120 * np.exp(-k / .01)) * k) * np.exp(-k / .045)
    add(s * np.minimum(1, k / .002), at, g, pan)

S2 = W['עד'] - .12; S4 = W['בקבוצת'] - .12
rumble(0, S2, .05)                      # the mixers on the road (real footage)
rumble(12.7, 14.5, .035)                # the truck behind the engineer (3D)
rumble(S4, 25.55, .045)                 # the pour (real footage)
slump = W['שקיעה'] if 'שקיעה' in W else 16.0
ping(16.009 + .45, 1150, .05, .16)      # the cone lifts off the plate
# v4: the cubes are filled in the AI shot (no set-down), so no knocks
rumble(25.55, 29.0, .03)                # the pump on the roof (AI shot)

pk = max(np.abs(L).max(), np.abs(R).max()); print('sfx peak', round(float(pk), 3))
out = np.clip(np.stack([L, R], 1), -1, 1)
with wave.open(os.path.join(HERE, 'out', 'sfx.wav'), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype('<i2').tobytes())
print('sfx.wav', round(n / SR, 2), 's')
