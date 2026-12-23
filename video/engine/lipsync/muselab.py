#!/usr/bin/env python3
"""MUSE LAB: local MuseTalk 1.5 lip sync for rendered Pixar / AI shots, with every fix learned on the Kurkoos reels.

  python3 muselab.py doctor
  python3 muselab.py plate  --clip CLIP.mp4 --from 7.46 --to 11.35 --audio VO.wav --start 0.00 --dur 2.80 --out out/plates_base/a2
  python3 muselab.py batch  --shots shots.txt --audio VO.wav [--root out]
  python3 muselab.py run    --plate DIR --audio VO.wav --start T0 --out DIR [--bbox-shift 0]
  python3 muselab.py fix    --base DIR --mt DIR
  python3 muselab.py qa     --base DIR --mt DIR [--audio VO.wav --start T0]
  python3 muselab.py sheet  --dirs DIR [DIR ...] --out sheet.jpg [--at 0.2,0.5,0.8] [--crop .15,.18,.85,.55]
  python3 muselab.py light  --in FINAL.mp4 --out FINAL_light.mp4
  python3 muselab.py sync   --mt DIR --audio VO.wav --start T0
  python3 muselab.py shift  --base DIR --mt DIR --frames-shift 2

doctor  checks the MuseTalk install (environment, weights, our inference patch), ffmpeg and memory.
plate   the base plate of one speaking shot, never a held frame: the clip's scene (FROM-TO, no cut inside) is
        motion-interpolated to 60 fps and fitted to the shot's DUR seconds with `lipsync.py retime --smooth`
        (speed ramps gently, nothing holds or jumps). FROM-TO may be a little longer or shorter than DUR.
batch   runs every line of a shots file, one shot at a time (MuseTalk takes ~7 GB on the CPU), then fixes and checks
        each one. Lines: NAME T0 [BASE_DIR]   (BASE_DIR defaults to ROOT/plates_base/NAME;
        the result goes to ROOT/plates_mt/NAME, MuseTalk's work and log to ROOT/musetalk/NAME). Done shots are skipped.
run     one shot: MuseTalk redraws the lower face of every frame of DIR from the voice slice START..START+len/fps.
fix     rebuilds the frames where MuseTalk lost the face and left the base mouth (a one-frame flash of another
        mouth: "גליצים") from the nearest good MuseTalk frames on both sides. Originals go to <mt>_raw.
qa      per shot: edited region, frames MuseTalk lost (fallback), jumps in the mouth, held frames, and the
        SyncNet sync (syncscore.py: sync at offset 0, the best offset, and conf), the measure that decides.
sheet   a strip of the mouth region of several shots, to look at with the eye before delivery.
sync    SyncNet measure of one shot (syncscore.py): sync at offset 0, best offset (+N: mouth N frames early), conf.
shift   delays an existing MuseTalk mouth by N frames without a new run (optical flow). Measured: it moves the peak to
        0 but halves the similarity (warp blur, feathered seam); prefer a new run with --audio-lead.
light   a copy that plays smoothly on any phone and in WhatsApp: 720p, H.264 Main 3.1, no B-frames, a key frame
        every second, AAC 44.1 kHz, faststart.

MuseTalk: video/lipsync-studio/models/musetalk (install/install_musetalk.sh), or MUSETALK_DIR / MUSETALK_PYTHON.
"""
import argparse, glob, os, re, shutil, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
LIPSYNC = HERE / 'lipsync.py'
MT = Path(os.environ.get('MUSETALK_DIR', REPO / 'video/lipsync-studio/models/musetalk'))
PATCH = REPO / 'video/lipsync-studio/install/musetalk_inference.patch'
WEIGHTS = ['models/musetalkV15/unet.pth', 'models/musetalkV15/musetalk.json', 'models/sd-vae/diffusion_pytorch_model.bin',
           'models/whisper/pytorch_model.bin', 'models/dwpose/dw-ll_ucoco_384.pth',
           'models/face-parse-bisent/79999_iter.pth', 'models/face-parse-bisent/resnet18-5c106cde.pth',
           'models/syncnet/latentsync_syncnet.pt']
NEED_GB = 7.5
AUDIO_LEAD = 0.06  # seconds: MuseTalk 1.5 draws the mouth ~60 ms ahead of its voice (SyncNet on 15 shots, 2026-12-16)
SYNCSCORE = HERE / 'syncscore.py'


def sh(cmd, **kw):
    return subprocess.run(cmd, shell=isinstance(cmd, str), check=True, **kw)


def mt_python():
    if os.environ.get('MUSETALK_PYTHON'): return os.environ['MUSETALK_PYTHON']
    for c in ('.venv/bin/python', '.venv/Scripts/python.exe'):
        if (MT / c).exists(): return str(MT / c)
    return None


def mem_available_gb():
    try:
        for l in open('/proc/meminfo'):
            if l.startswith('MemAvailable'): return int(l.split()[1]) / 1048576
    except OSError: pass
    return None


def frames(d):
    return sorted(glob.glob(os.path.join(d, '*.jpg')))


# ---------------------------------------------------------------- doctor
def doctor(a):
    ok = True
    def say(good, msg):
        nonlocal ok; ok &= good; print(('ok    ' if good else 'MISSING ') + msg)
    say(MT.is_dir(), f'MuseTalk checkout: {MT}')
    say(mt_python() is not None, f'MuseTalk Python environment: {mt_python() or MT / ".venv"}')
    for w in WEIGHTS: say((MT / w).exists(), f'weight {w}')
    inf = MT / 'scripts/inference.py'
    say(inf.exists() and 'keep one latent per frame' in inf.read_text(errors='ignore'),
        'inference.py carries the MUSE LAB patch (a frame without a face keeps its picture, output never ends early)')
    say(shutil.which('ffmpeg') is not None, 'ffmpeg on PATH')
    say(LIPSYNC.exists(), f'lipsync.py (plate retime and score): {LIPSYNC}')
    m = mem_available_gb()
    if m is not None: say(m >= NEED_GB, f'free memory {m:.1f} GB (MuseTalk needs ~{NEED_GB} GB; run one shot at a time)')
    print(f'cpus {os.cpu_count()}  (CPU speed: about 4-5 minutes of work per second of video)')
    if not ok:
        print('\nInstall: bash video/lipsync-studio/install/install_musetalk.sh  (applies the patch too), then run doctor again.')
    sys.exit(0 if ok else 1)


# ---------------------------------------------------------------- plate
def plate(a):
    out = Path(a.out); src = out.parent / (out.name + '_src')
    shutil.rmtree(src, ignore_errors=True); src.mkdir(parents=True)
    vf = f'minterpolate=fps=60:mi_mode=mci:mc_mode=aobmc:vsbmc=1,scale=-2:{a.height}:flags=lanczos,unsharp=5:5:0.4'
    sh(['ffmpeg', '-v', 'error', '-y', '-ss', str(getattr(a, 'from')), '-to', str(a.to), '-i', a.clip, '-vf', vf,
        '-q:v', '2', str(src / '%04d.jpg')])
    shutil.rmtree(out, ignore_errors=True)
    r = subprocess.run([sys.executable, str(LIPSYNC), 'retime', '--frames', str(src), '--src-fps', '60', '--smooth',
                        '--ramp', str(a.ramp), '--jaw', str(a.jaw), '--close', str(a.close), '--audio', a.audio,
                        '--start', str(a.start), '--dur', str(a.dur), '--fps', str(a.fps), '--out', str(out)],
                       capture_output=True, text=True)
    sys.stdout.write(r.stdout[-400:]); sys.stderr.write(r.stderr[-800:])
    if r.returncode: sys.exit(r.returncode)
    shutil.rmtree(src, ignore_errors=True)
    print(f'{out}: {len(frames(out))} frames for {a.dur} s')


# ---------------------------------------------------------------- run
def run_one(base, audio, start, out, work, fps=30, bbox_shift=0, extra_margin=10, parsing_mode='jaw', batch_size=4, audio_lead=None):
    """MuseTalk on one shot. Returns (musetalk_frames, plate_frames)."""
    py = mt_python()
    if not py: sys.exit('MuseTalk is not installed: run `muselab.py doctor`.')
    base, out, work = Path(base).resolve(), Path(out), Path(work).resolve()
    fb = frames(base); nf = len(fb)
    if not nf: sys.exit(f'{base}: no frames')
    import time
    for waited in range(0, 3600, 30):   # never two MuseTalk runs, never short of memory: wait (up to an hour), don't fail
        busy = subprocess.run(['pgrep', '-f', 'scripts.inference --inference_config'], capture_output=True, text=True).stdout.split()
        m = mem_available_gb()
        if not busy and (m is None or m >= NEED_GB): break
        if waited == 0:
            print(f'{base.name}: waiting ' + (f'for MuseTalk pid {busy[0]} to finish' if busy else f'for memory ({m:.1f} GB free, need {NEED_GB})'), flush=True)
        time.sleep(30)
    else:
        sys.exit(f'{base.name}: still no room for MuseTalk after an hour (another run or too little memory)')
    shutil.rmtree(work, ignore_errors=True); work.mkdir(parents=True)
    sh(['ffmpeg', '-v', 'error', '-y', '-framerate', str(fps), '-i', str(base / '%04d.jpg'), '-c:v', 'libx264', '-crf', '12',
        '-pix_fmt', 'yuv420p', str(work / 'in.mp4')])
    # 16 kHz mono; one second of silence after the slice, because MuseTalk stops where its audio ends
    # the slice starts AUDIO_LEAD earlier: MuseTalk's mouth runs that far ahead of its voice (SyncNet, section 5)
    s0 = start - (AUDIO_LEAD if audio_lead is None else audio_lead)
    af = (f'adelay={int(round(-s0 * 1000))}:all=1,' if s0 < 0 else '') + 'apad=pad_dur=1'
    sh(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, s0):.3f}', '-t', f'{nf / fps + min(0, s0):.3f}', '-i', str(Path(audio).resolve()),
        '-af', af, '-ar', '16000', '-ac', '1', str(work / 'vo.wav')])
    (work / 'musetalk.yaml').write_text(f'task_0:\n  video_path: "{work / "in.mp4"}"\n  audio_path: "{work / "vo.wav"}"\n'
                                        f'  bbox_shift: {int(bbox_shift)}\n')
    ff = shutil.which('ffmpeg')
    with open(work / 'log.txt', 'w') as log:
        r = subprocess.run([py, '-m', 'scripts.inference', '--inference_config', str(work / 'musetalk.yaml'),
                            '--result_dir', str(work), '--version', 'v15', '--unet_model_path', 'models/musetalkV15/unet.pth',
                            '--unet_config', 'models/musetalkV15/musetalk.json', '--fps', str(round(fps)),
                            '--batch_size', str(batch_size), '--extra_margin', str(extra_margin),
                            '--parsing_mode', parsing_mode, '--ffmpeg_path', str(Path(ff).parent) if ff else './'],
                           cwd=MT, stdout=log, stderr=subprocess.STDOUT)
    res = sorted(work.rglob('*.mp4'), key=lambda p: p.stat().st_mtime)
    res = [p for p in res if p.name != 'in.mp4']
    if r.returncode or not res:
        print(f'MuseTalk FAILED on {base.name}: see {work / "log.txt"}'); return 0, nf
    fd = work / 'f'; fd.mkdir()
    sh(['ffmpeg', '-v', 'error', '-y', '-i', str(res[-1]), '-vf', f'fps={fps}', '-q:v', '2', str(fd / '%04d.jpg')])
    fm = frames(fd); k = len(fm)
    tmp = Path(str(out) + '.tmp'); shutil.rmtree(tmp, ignore_errors=True); tmp.mkdir(parents=True)
    for j in range(nf):   # a frame MuseTalk did not return keeps the base plate (smooth body), never a held frame
        shutil.copy(fm[j] if j < k else fb[j], tmp / f'{j + 1:04d}.jpg')
    shutil.rmtree(out, ignore_errors=True); tmp.rename(out)
    return k, nf


def run(a):
    out = Path(a.out); work = Path(a.work or out.parent.parent / 'musetalk' / out.name)
    k, nf = run_one(a.plate, a.audio, a.start, out, work, a.fps, a.bbox_shift, a.extra_margin, a.parsing_mode, a.batch_size, a.audio_lead)
    if not k: sys.exit(1)
    print(f'{out.name}: {k} MuseTalk frames for {nf} plate frames' + ('' if k >= nf else f'  (frames {k + 1}-{nf} keep the base)'))
    fix_one(a.plate, str(out)); qa_one(a.plate, str(out), a.audio, a.start, a.fps)


# ---------------------------------------------------------------- fix / qa
def _stack(fs, size=(274, 480)):
    import numpy as np
    from PIL import Image
    return np.stack([np.asarray(Image.open(f).convert('L').resize(size), np.float32) for f in fs])


def _region(base, mt):
    import numpy as np
    fa, fm = frames(base), frames(mt); k = min(len(fa), len(fm))
    A, M = _stack(fa[:k]), _stack(fm[:k])
    D = np.abs(M - A); R = (D > 12).mean(0) > .15          # pixels MuseTalk changed on 15%+ of the frames
    if R.sum() < 50: return None
    ys, xs = np.where(R)
    return A, M, D, (ys.min(), ys.max() + 1, xs.min(), xs.max() + 1), fa, fm, k


def _fallback(D, box):
    import numpy as np
    y0, y1, x0, x1 = box
    ed = D[:, y0:y1, x0:x1].mean((1, 2))
    return ed, sorted(set(np.where(ed < .25 * np.median(ed))[0].tolist()))


def _warp(img, base_from, base_to):
    """Move img (drawn on base_from's geometry) onto base_to's geometry by optical flow between the two base frames."""
    import cv2, numpy as np
    sc = .5
    g_to = cv2.cvtColor(cv2.resize(base_to, None, fx=sc, fy=sc), cv2.COLOR_RGB2GRAY)
    g_from = cv2.cvtColor(cv2.resize(base_from, None, fx=sc, fy=sc), cv2.COLOR_RGB2GRAY)
    flow = cv2.calcOpticalFlowFarneback(g_to, g_from, None, .5, 4, 21, 3, 5, 1.1, 0)   # where each pixel of 'to' sits in 'from'
    h, w = img.shape[:2]; flow = cv2.resize(flow, (w, h)) / sc
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    return cv2.remap(img, gx + flow[..., 0], gy + flow[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def fix_one(base, mt):
    """Rebuild lost-face frames: the nearest good MuseTalk frames on both sides are moved onto this frame's head
    position (optical flow between the base frames, so a moving head leaves no double image), mixed by distance,
    and laid into the base frame inside a feathered box around the mouth. Detection reads the untouched MuseTalk
    output (<mt>_raw once it exists), so running fix again is safe."""
    import cv2, numpy as np
    from PIL import Image
    name = Path(mt).name
    raw = Path(mt).parent.with_name(Path(mt).parent.name + '_raw') / name
    src = str(raw) if raw.is_dir() else mt
    g = _region(base, src)
    if g is None: print(f'{name}: no edited region found (did MuseTalk find the face?)'); return []
    A, M, D, box, fa, fr, k = g
    _, bad = _fallback(D, box)
    if not bad: print(f'{name}: no lost-face frames'); return []
    if not raw.is_dir(): shutil.copytree(mt, raw)
    fr, fm = frames(raw), frames(mt)
    good = [i for i in range(k) if i not in bad]
    if not good: print(f'{name}: MuseTalk lost the face on every frame: regenerate the shot or leave it'); return bad
    rd = lambda f: np.asarray(Image.open(f).convert('RGB'))
    b0 = rd(fa[0]); H, W = b0.shape[:2]
    y0, y1, x0, x1 = box; sy, sx = H / 480, W / 274
    py, px = (y1 - y0) * .25, (x1 - x0) * .25
    mask = np.zeros((H, W), np.float32)
    mask[max(0, int((y0 - py) * sy)):min(H, int((y1 + py) * sy)), max(0, int((x0 - px) * sx)):min(W, int((x1 + px) * sx))] = 1
    k_ = int(.06 * W) | 1; mask = cv2.GaussianBlur(mask, (k_, k_), 0)[..., None]
    fit = lambda im: im if im.shape[:2] == (H, W) else cv2.resize(im, (W, H))
    for i in bad:
        p = max([j for j in good if j < i], default=None); q = min([j for j in good if j > i], default=None)
        p = q if p is None else p; q = p if q is None else q
        bi = rd(fa[i])
        wp = _warp(fit(rd(fr[p])), rd(fa[p]), bi).astype(np.float32)
        wq = wp if q == p else _warp(fit(rd(fr[q])), rd(fa[q]), bi).astype(np.float32)
        w = 0 if p == q else (i - p) / (q - p)
        mix = wp * (1 - w) + wq * w
        out = bi.astype(np.float32) * (1 - mask) + mix * mask
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(fm[i], quality=95)
    print(f'{name}: rebuilt lost-face frames {[i + 1 for i in bad]}')
    return bad


def qa_one(base, mt, audio=None, start=None, fps=30):
    import numpy as np
    name = Path(mt).name; g = _region(base, mt)
    if g is None: print(f'{name}: FAIL no edited region (MuseTalk did not find the face)'); return False
    A, M, D, box, fa, fm, k = g
    y0, y1, x0, x1 = box
    ed, bad = _fallback(D, box)
    md = np.abs(np.diff(M[:, y0:y1, x0:x1], axis=0)).mean((1, 2)); ad = np.abs(np.diff(A[:, y0:y1, x0:x1], axis=0)).mean((1, 2))
    jumps = [i + 2 for i in range(k - 1) if md[i] > ad[i] + 3 * np.median(np.abs(md - ad)) + 2.5]
    whole = np.abs(np.diff(M, axis=0)).mean((1, 2)); held = int((whole < .15).sum())
    count = 'ok' if len(fm) == len(fa) else f'MISMATCH {len(fm)} vs base {len(fa)}'
    line = (f'{name}: frames {count}  lost-face {[i + 1 for i in bad] or "none"}  jumps {jumps[:12] or "none"}  '
            f'held {held}  mouth change {np.median(md):.2f} vs body {np.median(ad):.2f}')
    if audio is not None and start is not None:
        if (MT / 'models/syncnet/latentsync_syncnet.pt').exists():   # SyncNet: the real measure (syncscore.py)
            r = subprocess.run([sys.executable, str(SYNCSCORE), '--frames', mt, '--audio', audio, '--start', str(start),
                                '--fps', str(fps)], capture_output=True, text=True)
            s = re.search(r'sync (-?[\d.]+)\s+best offset ([+-]?\d+) \((-?[\d.]+)\)\s+conf (-?[\d.]+)', r.stdout)
            line += (f'  SyncNet sync {s.group(1)} (best {s.group(3)} at {s.group(2)}, conf {s.group(4)})' if s
                     else '  SyncNet ?')
        else:
            r = subprocess.run([sys.executable, str(LIPSYNC), 'score', '--frames', mt, '--audio', audio, '--start', str(start),
                                '--fps', str(fps)], capture_output=True, text=True)
            s = re.search(r'sync (-?[\d.]+)', r.stdout)
            line += f'  open/close score {s.group(1) if s else "?"} (no SyncNet weights)'
    print(line)
    return not bad and not jumps and len(fm) == len(fa)


def fix(a): fix_one(a.base, a.mt)
def qa(a): sys.exit(0 if qa_one(a.base, a.mt, a.audio, a.start, a.fps) else 1)


def shift_one(base, mt, d):
    """Delay the MuseTalk mouth by d frames (d < 0: advance it) without a new MuseTalk run: frame k gets the mouth of
    MuseTalk frame k-d, moved onto frame k's head by optical flow, inside a feathered box around the mouth. The body
    stays exactly the base plate's. Reads <mt>_raw (the untouched MuseTalk output, made on first use)."""
    import cv2, numpy as np
    from PIL import Image
    name = Path(mt).name
    raw = Path(mt).parent.with_name(Path(mt).parent.name + '_raw') / name
    if not raw.is_dir(): shutil.copytree(mt, raw)
    g = _region(base, str(raw))
    if g is None: print(f'{name}: no edited region found'); return
    A, M, D, box, fa, fr, k = g
    _, bad = _fallback(D, box)
    good = [i for i in range(k) if i not in bad]
    rd = lambda f: np.asarray(Image.open(f).convert('RGB'))
    H, W = rd(fa[0]).shape[:2]
    y0, y1, x0, x1 = box; sy, sx = H / 480, W / 274; py, px = (y1 - y0) * .25, (x1 - x0) * .25
    mask = np.zeros((H, W), np.float32)
    mask[max(0, int((y0 - py) * sy)):min(H, int((y1 + py) * sy)), max(0, int((x0 - px) * sx)):min(W, int((x1 + px) * sx))] = 1
    kk = int(.06 * W) | 1; mask = cv2.GaussianBlur(mask, (kk, kk), 0)[..., None]
    fit = lambda im: im if im.shape[:2] == (H, W) else cv2.resize(im, (W, H))
    fm = frames(mt)
    for i in range(k):
        j = min(max(i - d, 0), k - 1)
        if j in bad: j = min(good, key=lambda g_: abs(g_ - j))   # never take a lost-face mouth
        bi = rd(fa[i])
        src = fit(rd(fr[j])) if j == i else _warp(fit(rd(fr[j])), rd(fa[j]), bi)
        out = bi.astype(np.float32) * (1 - mask) + src.astype(np.float32) * mask
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(fm[i], quality=95)
    print(f'{name}: mouth shifted by {d:+d} frames')


def shift(a): shift_one(a.base, a.mt, a.frames_shift)


def sync(a):
    sys.exit(subprocess.run([sys.executable, str(SYNCSCORE), '--frames', a.mt or a.plate, '--audio', a.audio,
                             '--start', str(a.start), '--fps', str(a.fps)]).returncode)


# ---------------------------------------------------------------- batch
def batch(a):
    root = Path(a.root); rows = []
    for l in open(a.shots, encoding='utf-8'):
        l = l.split('#')[0].split()
        if not l: continue
        name, t0 = l[0], float(l[1])
        base = l[2] if len(l) > 2 and l[2] != '-' else str(root / 'plates_base' / name)
        rows.append((name, t0, base, int(l[3]) if len(l) > 3 else a.bbox_shift))
    for name, t0, base, bs in rows:
        out = root / 'plates_mt' / name
        if out.is_dir() and len(frames(out)) == len(frames(base)):
            print(f'{name}: already done'); continue
        k, nf = run_one(base, a.audio, t0, out, root / 'musetalk' / name, a.fps, bs, a.extra_margin, a.parsing_mode, a.batch_size, a.audio_lead)
        if not k: continue
        print(f'{name}: {k} MuseTalk frames for {nf} plate frames' + ('' if k >= nf else f'  (frames {k + 1}-{nf} keep the base)'), flush=True)
        fix_one(base, str(out))
    print('\nQA')
    for name, t0, base, bs in rows:
        out = root / 'plates_mt' / name
        if out.is_dir(): qa_one(base, str(out), a.audio, t0, a.fps)
        else: print(f'{name}: not done')


# ---------------------------------------------------------------- sheet / light
def sheet(a):
    from PIL import Image, ImageDraw
    at = [float(x) for x in a.at.split(',')]; c = [float(x) for x in a.crop.split(',')]
    W, H = 240, 200; cells = []
    for d in a.dirs:
        fs = frames(d)
        for t in at:
            if not fs: continue
            im = Image.open(fs[min(len(fs) - 1, int(t * (len(fs) - 1)))]); w, h = im.size
            im = im.crop((int(w * c[0]), int(h * c[1]), int(w * c[2]), int(h * c[3]))).resize((W, H))
            ImageDraw.Draw(im).text((4, 4), f'{Path(d).name} {t:.2f}', fill=(255, 255, 0)); cells.append(im)
    cols = len(at); rows = (len(cells) + cols - 1) // cols
    s = Image.new('RGB', (cols * W, rows * H))
    for i, im in enumerate(cells): s.paste(im, ((i % cols) * W, (i // cols) * H))
    s.save(a.out); print(a.out)


def light(a):
    sh(['ffmpeg', '-v', 'error', '-y', '-i', a.inp, '-vf', 'scale=720:1280:flags=lanczos,format=yuv420p', '-c:v', 'libx264',
        '-profile:v', 'main', '-level', '3.1', '-bf', '0', '-g', '30', '-keyint_min', '30', '-sc_threshold', '0', '-crf', '22',
        '-maxrate', '2500k', '-bufsize', '5000k', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-movflags', '+faststart', a.out])
    print(a.out, f'{os.path.getsize(a.out) / 1e6:.1f} MB')


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('cmd', choices=['doctor', 'plate', 'run', 'batch', 'fix', 'qa', 'sheet', 'light', 'shift', 'sync'])
    p.add_argument('--clip'); p.add_argument('--from', type=float); p.add_argument('--to', type=float)
    p.add_argument('--audio'); p.add_argument('--start', type=float); p.add_argument('--dur', type=float)
    p.add_argument('--fps', type=float, default=30); p.add_argument('--height', type=int, default=1920)
    p.add_argument('--ramp', type=float, default=.05); p.add_argument('--jaw', type=float, default=.04)
    p.add_argument('--close', type=float, default=.6)
    p.add_argument('--plate'); p.add_argument('--out'); p.add_argument('--work')
    p.add_argument('--bbox-shift', type=int, default=0, help='MuseTalk v1 only: v1.5 (our default) forces 0, so this does nothing there')
    p.add_argument('--extra-margin', type=int, default=10, help='MuseTalk: pixels added below the chin in the face crop')
    p.add_argument('--parsing-mode', default='jaw', choices=['jaw', 'raw'], help='MuseTalk: blend mask follows the jaw (default)')
    p.add_argument('--batch-size', type=int, default=4)
    p.add_argument('--audio-lead', type=float, default=None, help=f'MuseTalk: start the voice slice this many seconds early (default {AUDIO_LEAD})')
    p.add_argument('--frames-shift', type=int, default=0, help='shift: delay the mouth by this many frames (negative: advance)')
    p.add_argument('--shots'); p.add_argument('--root', default='out')
    p.add_argument('--base'); p.add_argument('--mt')
    p.add_argument('--dirs', nargs='+'); p.add_argument('--at', default='.2,.5,.8'); p.add_argument('--crop', default='.15,.18,.85,.55')
    p.add_argument('--in', dest='inp')
    a = p.parse_args()
    {'doctor': doctor, 'plate': plate, 'run': run, 'batch': batch, 'fix': fix, 'qa': qa, 'sheet': sheet, 'light': light,
     'shift': shift, 'sync': sync}[a.cmd](a)
