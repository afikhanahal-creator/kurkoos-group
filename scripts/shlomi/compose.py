"""The edit of a daily Shlomi reel: shots cut to the voice, word-by-word captions, cover, moral card, music, checks.

    python3 scripts/shlomi/compose.py <work folder with edit.json, voice.wav and the clips>

Out: reel.mp4 (1080x1920, 30 fps, exactly `seconds` long, -14 LUFS), cover.jpg, qa.json. Frame 0 of the reel is the cover.
Text sits between y 1000 and 1500: Instagram and TikTok cover the top 250 and the bottom 400 pixels with their buttons.
"""
import json, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path[:0] = [os.path.join(ROOT, 'video', 'engine'), os.path.join(ROOT, 'video', 'engine', 'kreel')]
from hebtext import font, render_text
W, H, FPS = 1080, 1920, 30
RED, WHITE = (169, 11, 12), (255, 255, 255)
D = os.path.abspath(sys.argv[1]); P = lambda n: os.path.join(D, n)
E = json.load(open(P('edit.json'), encoding='utf-8')); N = int(E['seconds'] * FPS); TITLE = 1.7
run = lambda c, **k: subprocess.run(c, check=True, capture_output=True, **k)

# ---------- pictures of text (RGBA, drawn once) ----------
def fit(t, size, weight, width):
    while size > 30 and render_text(t, size, WHITE, weight).width > width: size -= 2
    return size
def shade(y0, y1, a):
    g = np.zeros((H, W, 4), np.uint8); g[..., :3] = (10, 26, 40)
    r = np.clip((np.arange(H) - y0) / (y1 - y0), 0, 1); g[..., 3] = (r * r * (3 - 2 * r) * a * 255).astype(np.uint8)[:, None]
    return Image.fromarray(g)
def centre(im, t, y, size, weight=700, color=WHITE):
    r = render_text(t, size, color, weight); im.alpha_composite(r, ((W - r.width) // 2, int(y - r.height / 2)))
def logo(w):
    l = Image.open(os.path.join(ROOT, 'video/assets/logo-white.png')).convert('RGBA'); return l.resize((w, round(l.height * w / l.width)), Image.LANCZOS)
def title_layer():
    im = shade(760, 1400, .88); a, b = E['cover']
    s = min(fit(a, 112, 700, 920), fit(b, 112, 700, 860))
    centre(im, a, 1040, s)
    r = render_text(b, s, WHITE, 700); x, y = (W - r.width) // 2, 1040 + round(s * 1.22)
    ImageDraw.Draw(im).rounded_rectangle((x - 26, y - r.height / 2 - 12, x + r.width + 26, y + r.height / 2 + 12), 14, fill=RED + (255,))
    im.alpha_composite(r, (x, int(y - r.height / 2)))
    centre(im, E['sub'], 1330, fit(E['sub'], 50, 400, 900), 400)
    return im
def badge():
    t = render_text('הדמיה להמחשה', 28, WHITE, 400); im = Image.new('RGBA', (t.width + 36, 52), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle((0, 0, im.width - 1, 51), 26, fill=(10, 26, 40, 150)); im.alpha_composite(t, (18, (52 - t.height) // 2)); return im
def moral_layer():
    im = Image.new('RGBA', (W, H), (10, 26, 40, 214)); ws = E['moral'].split(); lines, cur = [], ''
    for w in ws:
        if cur and render_text(cur + ' ' + w, 104, WHITE).width > 880: lines.append(cur); cur = w
        else: cur = (cur + ' ' + w).strip()
    lines.append(cur); y = 800 - (len(lines) - 1) * 64
    for l in lines:   # one baseline step for every line, whatever letters it has
        ImageDraw.Draw(im).text((W // 2, y + 34), l, font=font(700, 104), fill=WHITE + (255,), direction='rtl', anchor='ms'); y += 128
    ImageDraw.Draw(im).rectangle((W // 2 - 60, y - 20, W // 2 + 60, y - 13), fill=RED + (255,))
    l = logo(330); im.alpha_composite(l, ((W - l.width) // 2, y + 60))
    centre(im, 'עקבו אחרי שלומי. כל יום, דבר אחד על בנייה', y + 60 + l.height + 70, 46, 400); return im

BIND = {'של', 'על', 'את', 'עם', 'כמו', 'אל', 'כל', 'גם', 'רק', 'לא', 'בין', 'אחרי', 'לפני', 'בלי', 'אם', 'כי', 'או', 'איפה', 'מי'}
# ---------- captions: groups of up to 4 words, the spoken word on red ----------
def groups():
    gs, cur = [], []
    for i, w in enumerate(E['words']):
        if cur and (w['shot'] != E['words'][cur[0]]['shot'] or len(' '.join(E['words'][k]['text'] for k in cur + [i])) > 22 or len(cur) == 4): gs.append(cur); cur = []
        cur.append(i)
        if re.search(r'[.?!,:]$', w['text']): gs.append(cur); cur = []
    if cur: gs.append(cur)
    for a, b in zip(gs, gs[1:]):   # "של" or "את" opens the next caption, it never ends one
        if len(a) > 1 and E['words'][a[-1]]['text'] in BIND and E['words'][a[-1]]['shot'] == E['words'][b[0]]['shot']: b.insert(0, a.pop())
    out = []   # a single short word joins the group before it when they belong to the same shot
    for g in gs:
        t = lambda q: ' '.join(E['words'][k]['text'] for k in q)
        if out and len(g) == 1 and E['words'][g[0]]['shot'] == E['words'][out[-1][0]]['shot'] and len(t(out[-1] + g)) <= 24 and not re.search(r'[.?!]$', t(out[-1])): out[-1] = out[-1] + g
        else: out.append(g)
    return out
CAPY, SIZE = 1420, 70
def caption(g, active):
    gap, parts = 18, [render_text(re.sub(r'[.,:]$', '', E['words'][k]['text']), SIZE, WHITE, 700, pad=6) for k in g]
    w = sum(p.width for p in parts) + gap * (len(parts) - 1); s = min(1, 900 / w)
    im = Image.new('RGBA', (w + 64, 124), (0, 0, 0, 0)); d = ImageDraw.Draw(im); d.rounded_rectangle((0, 0, im.width - 1, 123), 26, fill=(10, 26, 40, 205))
    x = im.width - 32; f = font(700, SIZE)
    for k, p in zip(g, parts):
        x -= p.width; t = re.sub(r'[.,:]$', '', E['words'][k]['text'])
        if k == active: d.rounded_rectangle((x - 5, 14, x + p.width + 5, 109), 16, fill=RED + (255,))
        # one baseline for every word, whatever letters it has
        l, _, _, _ = f.getbbox(t, direction='rtl'); d.text((x + 6 - l, 86), t, font=f, fill=WHITE + (255,), direction='rtl', anchor='ls')
        x -= gap
    return im if s == 1 else im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
fr = lambda t: int(round(t * FPS)); GS = groups(); CAP = [None] * N; cache = {}
for gi, g in enumerate(GS):
    a = fr(E['words'][g[0]]['start']); last = E['words'][g[-1]]
    nxt = fr(E['words'][GS[gi + 1][0]]['start']) if gi + 1 < len(GS) else fr(last['end'] + .3)
    b = min(nxt, fr(last['end'] + .45), N)
    for n in range(max(1, a), b):
        act = max((k for k in g if fr(E['words'][k]['start']) <= n), default=g[0])
        if (gi, act) not in cache: cache[gi, act] = caption(g, act)
        CAP[n] = (gi, act)

def blend(f, im, x, y, k=1.0):
    a = np.asarray(im); h, w = a.shape[:2]; r = f[y:y + h, x:x + w]; al = a[..., 3:4].astype(np.uint16) * int(k * 256) >> 8
    r[:] = ((r * (255 - al) + a[..., :3] * al) // 255).astype(np.uint8)
def frames(shot, n):
    c = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', shot['file'], '-vf', f'fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}', '-frames:v', str(n), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    last, got = None, 0
    for _ in range(n):
        b = c.stdout.read(W * H * 3)
        if len(b) == W * H * 3: last = np.frombuffer(b, np.uint8).reshape(H, W, 3); got += 1
        if last is None: raise SystemExit('קליפ ריק: ' + shot['file'])
        yield last.copy()
    c.stdout.close(); c.kill(); c.wait(); HELD.append(n - got)

TL, BD, ML, LG, HELD = title_layer(), badge(), moral_layer(), logo(150), []
still = Image.open(E['shots'][0]['still']).convert('RGB'); s = max(W / still.width, H / still.height); still = still.resize((round(still.width * s), round(still.height * s)), Image.LANCZOS)
ox, oy = (still.width - W) // 2, (still.height - H) // 2; cov = np.asarray(still.crop((ox, oy, ox + W, oy + H))).copy()
blend(cov, TL, 0, 0); blend(cov, LG, (W - LG.width) // 2, 1450); Image.fromarray(cov).save(P('cover.jpg'), quality=92)

enc = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', P('voice.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-maxrate', '9M', '-bufsize', '18M', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'pcm_s16le', '-f', 'mov', P('cut.mov')], stdin=subprocess.PIPE)
n, ends = 0, [fr(s['end']) for s in E['shots']]
def put(f):
    global n
    if n == 0: f = cov
    else:
        t = n / FPS
        if t < TITLE: blend(f, TL, 0, 0, min(1, (TITLE - t) / .3))
        else: blend(f, BD, 60, 270); blend(f, LG, W - LG.width - 60, 262)
        if CAP[n]: im = cache[CAP[n]]; blend(f, im, (W - im.width) // 2, (1470 if t < TITLE else CAPY) - im.height // 2)
    enc.stdin.write(f.tobytes()); n += 1
for sh, e in zip(E['shots'], ends):
    for f in frames(sh, e - n): put(f); tail = f
speech_end = n; soft = np.asarray(Image.fromarray(tail).filter(ImageFilter.GaussianBlur(14)))
while n < N:
    k = min(1, (n - speech_end) / 9); f = soft.copy() if k == 1 else (tail * (1 - k) + soft * k).astype(np.uint8); blend(f, ML, 0, 0, k); enc.stdin.write(f.tobytes()); n += 1
enc.stdin.close()
if enc.wait(): raise SystemExit('הקידוד נכשל')

# ---------- sound: a quiet synthesised bed under the voice, no transition sounds, then the noise check ----------
os.makedirs(P('out'), exist_ok=True)
json.dump({'duration': E['seconds'], 'music': {'quiet': True, 'bpm': 92}, 'scenes': [{'start': 0, 'end': E['seconds'], 'shots': [{'len': E['seconds']}], 'effects': []}, {'start': E['seconds'] - 1.5, 'end': E['seconds'], 'shots': [{'len': 1.5}], 'effects': []}]}, open(P('project.json'), 'w'))
run([sys.executable, os.path.join(ROOT, 'video/engine/kreel/music.py'), P('project.json')])
r = subprocess.run([sys.executable, os.path.join(ROOT, 'video/engine/loudness.py'), P('cut.mov'), '--music', P('out/music.wav'), '-o', P('reel_a.mp4')], capture_output=True, text=True)
if r.returncode: raise SystemExit('סאונד: ' + r.stderr[-600:])
loud = json.loads(r.stdout)
run(['ffmpeg', '-y', '-v', 'error', '-i', P('reel_a.mp4'), '-c', 'copy', '-t', str(E['seconds']), '-movflags', '+faststart', P('reel.mp4')])
run(['ffmpeg', '-y', '-v', 'error', '-i', P('reel.mp4'), '-vn', '-ar', '48000', '-c:a', 'pcm_s16le', P('mix.wav')])
noise = subprocess.run([sys.executable, os.path.join(ROOT, 'video/engine/kreel/vo_noise.py'), 'check', P('mix.wav'), P('voice.wav')], capture_output=True, text=True)

# ---------- checks ----------
pr = json.loads(run(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', P('reel.mp4')], text=True).stdout)
v = next(s for s in pr['streams'] if s['codec_type'] == 'video'); sec = int(v['nb_frames']) / FPS; fail = []
if (v['width'], v['height']) != (W, H): fail.append('הגודל לא 1080x1920')
if abs(sec - E['seconds']) > .05: fail.append(f'האורך {sec:.2f} שניות')
if noise.returncode: fail.append('רעש בפסקול: ' + noise.stdout.strip())
if abs(float(loud['after']['input_i']) + 14) > 1: fail.append('עוצמת הקול ' + loud['after']['input_i'])
miss = [w['text'] for w in E['words'] if not CAP[min(N - 1, max(1, fr((w['start'] + w['end']) / 2)))]]
if miss: fail.append('מילים בלי כתובית: ' + ' '.join(miss[:5]))
if max(HELD) > 12: fail.append(f'קליפ קצר מהקריינות ב-{max(HELD)} פריימים')
f0 = np.asarray(Image.open(__import__('io').BytesIO(run(['ffmpeg', '-v', 'error', '-i', P('reel.mp4'), '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-']).stdout)).convert('RGB')).astype(int)
if np.abs(f0 - cov).mean() > 6: fail.append('הפריים הראשון אינו הקאבר')
qa = {'seconds': sec, 'speech_end': round(speech_end / FPS, 2), 'captions': len(GS), 'held_frames': HELD, 'loudness': loud['after'], 'noise': noise.stdout.strip(), 'mb': round(os.path.getsize(P('reel.mp4')) / 1e6, 1), 'fail': fail}
json.dump(qa, open(P('qa.json'), 'w'), ensure_ascii=False, indent=1); print(json.dumps(qa, ensure_ascii=False))
