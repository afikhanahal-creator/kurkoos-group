"""Track the flat props the edit draws on, per plate frame (plate pixels, 1097x1920):
binder cover (dark) in a1/d5 -> the original Kurkoos logo; the sale document (white) in a4 -> the red "מס שבח" stamp;
the blank desk calendar (white) in c1 -> "30 יום". Output media/track.json {dir: [[x, y, w, h] or null, ...]}
python3 track.py [dir ...]"""
import cv2, json, os, sys, numpy as np
SPEC = {  # dir: ('white', search box as fractions x0,y0,x1,y1) or ('tpl', first-frame box x,y,w,h in plate pixels)
    'a1': ('tpl', (330, 810, 390, 450)),
    'a4': ('tpl', (300, 845, 420, 490)),
    'c1': ('white', (.45, .25, .95, .65)),
    'd5': ('tpl', (355, 765, 350, 410), 0),   # the binder faces the camera once he is up (frame 35 on)
}
def tpl_track(d, b0, start=0):
    # follow the first frame's patch by template matching near the last position (translation only)
    fs = sorted(os.listdir(f'out/plates/{d}')); x, y, w, h = b0
    g = lambda f: cv2.cvtColor(cv2.imread(f'out/plates/{d}/{f}'), cv2.COLOR_BGR2GRAY)
    T = g(fs[start])[y:y + h, x:x + w]; out = [None] * start
    for f in fs[start:]:
        im = g(f); R = 60; X0, Y0 = max(0, x - R), max(0, y - R)
        win = im[Y0:y + h + R, X0:x + w + R]
        r = cv2.matchTemplate(win, T, cv2.TM_CCOEFF_NORMED); _, sc, _, (mx, my) = cv2.minMaxLoc(r)
        x, y = X0 + mx, Y0 + my; out.append([x, y, w, h] if sc > .45 else None)
    return out
def box(img, kind, roi):
    h, w = img.shape[:2]; x0, y0, x1, y1 = int(roi[0] * w), int(roi[1] * h), int(roi[2] * w), int(roi[3] * h)
    hsv = cv2.cvtColor(img[y0:y1, x0:x1], cv2.COLOR_BGR2HSV)
    if kind == 'dark': m = ((hsv[..., 2] < 62) & (hsv[..., 1] < 120)).astype(np.uint8) * 255
    else: m = ((hsv[..., 2] > 200) & (hsv[..., 1] < 45)).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8)); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n < 2: return None
    i = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])); x, y, bw, bh, a = st[i]
    if a < 0.02 * (x1 - x0) * (y1 - y0): return None
    return [int(x + x0), int(y + y0), int(bw), int(bh)]
out = json.load(open('media/track.json')) if os.path.exists('media/track.json') else {}
for d in (sys.argv[1:] or SPEC):
    kind, roi, *st = SPEC[d]; fs = sorted(os.listdir(f'out/plates/{d}'))
    raw = tpl_track(d, roi, *st) if kind == 'tpl' else [box(cv2.imread(f'out/plates/{d}/{f}'), kind, roi) for f in fs]
    # smooth each coordinate over 5 frames (median) so the drawn mark does not shiver
    sm = []
    for i in range(len(raw)):
        win = [r for r in raw[max(0, i - 2):i + 3] if r]
        sm.append([int(np.median([r[k] for r in win])) for k in range(4)] if raw[i] and win else None)
    out[d] = sm; print(d, len(sm), sm[0], sm[len(sm) // 2], sm[-1])
json.dump(out, open('media/track.json', 'w'))
