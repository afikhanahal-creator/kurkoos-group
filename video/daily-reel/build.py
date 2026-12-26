"""Builds one daily Shlomi reel from a job folder, then checks it.  python3 video/daily-reel/build.py <job> [--plan | --clips | --stills]

<job>/article.json   pick.mjs output            <job>/script.txt   the narration, one sentence per line
<job>/vo/            tts.py output              <job>/clips/part1.mp4 ...   the Canva clips (9:16)
<job>/caption.txt    the social caption         <job>/job.json     the edit:
  {"title": "Hebrew file name",
   "shots": [{"clip": "part1", "in": 0.3, "word": 0, "kb": [[0.5,0.5,1],[0.5,0.48,1.06]], "logo": [384,820,170,0.2,1.8]}, ...],
   "graphics": [{"type": "number", "word": 14, "until": 18, "text": "30 יום", "sub": "לדווח"},
                {"type": "steps", "word": 30, "until": 44, "items": [[30, "היתר"], [34, "ביטוח"]]},
                {"type": "wrong" or "right", "word": 50, "until": 54, "text": "אחרי החתימה"},
                {"type": "place", "word": 0, "until": 6, "text": "רחוב ...", "sub": "הוד השרון", "y": 300},
                {"type": "moral", "word": 70, "until": 78, "text": "בודקים לפני שחותמים"}],
   "key": [3, 14], "end_word": 80, "end": {"lines": ["...", "..."], "note": ""}, "cover": {"shot": 0, "at": 0.8, "lines": ["...", "..."], "sub": ""}}
   (cover: "clip_at": 3.2 instead of "at" takes that second of the clip itself; "lift": 150 raises the picture by 150 px, so that what he holds clears the title)
word / until / key / end_word are 0-based word numbers of the narration (--plan prints them with their times; --clips prints
the cuts inside each clip and makes <job>/out/clips.jpg). A shot runs from its word to the
next shot's word, always at the clip's own speed: a clip that is too short is an error, never stretched and never frozen. "shift": 0.15 in a shot starts it that
many seconds after its word (or before it, with a minus), when a clip's own cut falls a little off the narration.
Graphics sit under his face and above the captions by themselves; give "y" only after looking at the sheet.
end_word is the first word heard over the end card (leave it out: the card comes after the last word).

Output in <job>/final/: "<title>.mp4" (full), "<title> – קל.mp4" (under 6.6 MB, the Drive limit is about 7), "<title> – קאבר.jpg",
"<title> – כיתוב.txt", "<title>.srt", and <job>/out/sheet.jpg (one frame a second, to look at before delivery)."""
import json, os, re, shutil, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
SR, LEAD = 48000, .6
def run(*a, **k): return subprocess.run([str(x) for x in a], check=True, **k)
def out(*a): return subprocess.run([str(x) for x in a], check=True, capture_output=True, text=True).stdout.strip()
def die(m): sys.exit('STOP: ' + m)
def probe(p, what, stream='v:0'): return out('ffprobe', '-v', 'error', '-select_streams', stream, '-show_entries', what, '-of', 'csv=p=0', p)
def pcm(p, ss=0, d=None):
    a = ['ffmpeg', '-v', 'error', '-ss', str(ss)] + (['-t', str(d)] if d else []) + ['-i', p, '-vn', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(a, capture_output=True).stdout, np.float32).astype(float)

GLUE = set('את של על אל לא כל גם אם כי או יש אין עם בלי תוך לפי אחרי לפני בין עד כמו יותר פחות בדרך עורך שכר תעודת טופס היתר בית מס קבוצת כאן זה זו הוא היא'.split())
ENDS = re.compile(r'[.,?!:;…]["״]?$')
def cuts(p):
    """Times of the hard cuts inside a clip (Canva cuts between its storyboard shots)."""
    e = subprocess.run(['ffmpeg', '-hide_banner', '-i', p, '-vf', "scale=270:-2,select='gt(scene,0.22)',showinfo", '-an', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return [float(x) for x in re.findall(r'pts_time:([\d.]+)', e)]

def look(J, O):
    from PIL import Image, ImageDraw
    fs = sorted(f for f in os.listdir(f'{J}/clips') if f.endswith('.mp4')); S = Image.new('RGB', (15 * 170, len(fs) * 298))
    for r, f in enumerate(fs):
        p = f'{J}/clips/{f}'; d = float(probe(p, 'format=duration')); print(f, f'{d:.2f}s', probe(p, 'stream=width,height,r_frame_rate'), 'cuts at', [round(c, 2) for c in cuts(p)])
        for c in range(min(15, int(d))):
            run('ffmpeg', '-v', 'error', '-y', '-ss', c + .5, '-i', p, '-frames:v', 1, '-vf', 'scale=170:298', f'{O}/l.png'); m = Image.open(f'{O}/l.png'); ImageDraw.Draw(m).text((6, 4), f'{f[:-4]} {c + .5}', fill='yellow'); S.paste(m, (c * 170, r * 298))
    S.save(f'{O}/clips.jpg', quality=88); print('look at', f'{O}/clips.jpg')

def chunks(ws):
    """Caption groups: a phrase (up to punctuation or a long pause) split evenly into groups of 4 words / 22 letters at most,
    never right after a word that leans on the next one (על, של, תוך, עורך ... or a number)."""
    out, ph = [], []
    def close():
        i = 0
        while i < len(ph):
            left = ph[i:]; k = 1
            while k < min(4, len(left)) and len(' '.join(x['w'] for x in left[:k + 1])) <= 22: k += 1
            if k < len(left):
                if len(left) - k == 1 and k > 2: k -= 1
                while k > 1 and (left[k - 1]['w'] in GLUE or left[k - 1]['w'].isdigit()): k -= 1
            out.append(k); i += k
        ph.clear()
    for i, w in enumerate(ws):
        if ph and w['s'] - ph[-1]['e'] > .45: close()
        ph.append(w)
        if ENDS.search(w['w']): close()
    if ph: close()
    return out

def main():
    J = os.path.abspath(sys.argv[1]); O = os.path.join(J, 'out'); os.makedirs(O, exist_ok=True)
    if '--clips' in sys.argv: return look(J, O)
    vo = json.load(open(f'{J}/vo/words.json', encoding='utf-8')); ws = vo['words']
    if not str(vo.get('voice', '')).lower().startswith('nimrod'): die(f"the voice is {vo.get('voice')}, not Nimrod; make vo/ again with tts.py")
    if '--plan' in sys.argv:
        for i, w in enumerate(ws): print(i, f"{w['s']:.2f}", w['w'])
        print('voice', vo['duration'], 's'); return
    j = json.load(open(f'{J}/job.json', encoding='utf-8')); slug = json.load(open(f'{J}/article.json', encoding='utf-8'))['slug']
    ew = j.get('end_word'); end_at = ws[ew]['s'] - .1 if ew is not None else ws[-1]['e'] + .15
    dur = round(max(end_at + 3.4, ws[-1]['e'] + .9), 3)
    if not 30 <= dur + LEAD <= 46: die(f'the reel would be {dur + LEAD:.1f}s; the owner asked for 40 (35 to 45 is fine)')
    at = lambda i: ws[i]['s'] - .06
    # ---- shots, at the clips' own frame rate (no resampling: resampled or stretched clips look stuck) ----
    clips = {s['clip'] for s in j['shots']}; rates = {probe(f'{J}/clips/{c}.mp4', 'stream=r_frame_rate') for c in clips}
    if len(rates) > 1: die(f'the clips have different frame rates: {rates}')
    a, b = rates.pop().split('/'); fps = int(a) / int(b)
    if j['shots'][0]['word'] != 0: die('the first shot must start at word 0')
    used, shots, cc = {}, [], {c: cuts(f'{J}/clips/{c}.mp4') for c in clips}
    shutil.rmtree(f'{O}/plates', ignore_errors=True)
    for i, s in enumerate(j['shots']):
        t0 = 0 if i == 0 else round((at(s['word']) + s.get('shift', 0)) * fps) / fps
        t1 = round((at(j['shots'][i + 1]['word']) + j['shots'][i + 1].get('shift', 0)) * fps) / fps if i + 1 < len(j['shots']) else end_at + .15
        p = f"{J}/clips/{s['clip']}.mp4"; need = t1 - t0; have = float(probe(p, 'format=duration')) - s['in']
        if need < .7: die(f'shot {i} lasts {need:.2f}s, too short to read')
        if have < need: die(f"shot {i} needs {need:.2f}s from {s['clip']} at {s['in']}, only {have:.2f}s are left; pick an earlier 'in' or split the shot")
        x = [round(c, 2) for c in cc[s['clip']] if s['in'] + .06 < c < s['in'] + need - .02]
        if x: die(f"shot {i} ({s['clip']} {s['in']:.2f} to {s['in'] + need:.2f}) runs over a cut inside the clip at {x}; start after the cut, or split the shot there")
        for (x, y) in used.setdefault(s['clip'], []):
            if s['in'] < y - .15 and s['in'] + need > x + .15: print(f'WARNING: shot {i} repeats footage of {s["clip"]} already on screen')
        used[s['clip']].append((s['in'], s['in'] + need))
        d = f'{O}/plates/s{i}'; os.makedirs(d); n = int(np.ceil(need * fps)) + 1
        run('ffmpeg', '-v', 'error', '-y', '-ss', s['in'], '-i', p, '-frames:v', n, '-vf', 'scale=-2:1920:flags=lanczos,unsharp=5:5:0.4', '-q:v', 2, f'{d}/%04d.jpg')
        shots.append({**s, 'id': f's{i}', 't0': round(t0, 4), 't1': round(t1, 4), 'frames': len(os.listdir(d)), 'src_h': int(probe(p, 'stream=height'))})
    gr = []
    for g in j.get('graphics', []):
        g = {**g, 't0': ws[g['word']]['s'], 't1': ws[g['until']]['e'] + .25, 'y': g.get('y', 1000 if g['type'] == 'number' else 1130)}
        if 'items' in g: g['y'] = min(g['y'], 1290 - 92 * len(g['items']) - 48)
        if 'items' in g: g['items'] = [{'t': ws[i]['s'], 'text': x} for i, x in g['items']]
        gr.append(g)
    c = j['cover']; cs = shots[c['shot']]
    if 'clip_at' in c:      # a cover from any moment of that shot's clip, also one the reel itself does not show
        os.makedirs(f'{O}/plates/cover'); run('ffmpeg', '-v', 'error', '-y', '-ss', c['clip_at'], '-i', f"{J}/clips/{cs['clip']}.mp4", '-frames:v', 1, '-vf', 'scale=-2:1920:flags=lanczos,unsharp=5:5:0.4', '-q:v', 2, f'{O}/plates/cover/0001.jpg')
        cs = {**cs, 'id': 'cover', 't0': 0}; c = {**c, 'at': 0}
    ch = chunks([w for w in ws if w['s'] < end_at - .05])
    json.dump({'series': j.get('series', 'שלומי עושה סדר'), 'fps': fps, 'duration': dur, 'end_at': end_at, 'words': ws, 'chunks': ch, 'key': j.get('key', []), 'shots': shots, 'graphics': gr, 'end': j['end'],
               'cover': {**c, 'id': cs['id'], 't': cs['t0'] + c['at']}}, open(f'{O}/film.json', 'w', encoding='utf-8'), ensure_ascii=False)
    R = ['node', f'{HERE}/template/render.cjs', '--job', J]
    def sheet(times, src):
        from PIL import Image
        ims = [Image.open(f'{src}/t{t:.2f}.jpg').resize((216, 384)) for t in times]; cols = 10; rows = -(-len(ims) // cols)
        S = Image.new('RGB', (cols * 216, rows * 384)); [S.paste(m, (k % cols * 216, k // cols * 384)) for k, m in enumerate(ims)]; S.save(f'{O}/sheet.jpg', quality=88)
    times = [-1.0] + [x + .5 for x in range(int(dur))]
    run(*R, '--stills', ','.join(f'{t:.2f}' for t in times), '--outdir', f'{O}/stills'); sheet(times, f'{O}/stills')
    if '--stills' in sys.argv: print('look at', f'{O}/sheet.jpg'); return
    # ---- picture: 4 parallel chunks ----
    N = int(np.ceil(dur * fps)); q = -(-N // 4)
    ps = [subprocess.Popen([*R, '--from', str(i * q), '--to', str(min(N, (i + 1) * q)), '--out', f'{O}/p{i}.mp4']) for i in range(4)]
    if any([p.wait() for p in ps]): die('a render chunk failed')
    open(f'{O}/list.txt', 'w').write(''.join(f'file p{i}.mp4\n' for i in range(4)))
    run('ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', 0, '-i', f'{O}/list.txt', '-c', 'copy', f'{O}/film.mp4')
    # ---- sound: the clips' own ambience and the score, both far under the voice; no effects (house rule) ----
    from music import score
    n = int((dur + LEAD) * SR); bed = np.zeros(n); mus = np.zeros(n); voice = np.zeros(n); L = int(LEAD * SR)
    def add(dst, x, i): m = min(len(x), len(dst) - i); dst[i:i + m] += x[:m]
    for s in shots:
        x = pcm(f"{J}/clips/{s['clip']}.mp4", s['in'], s['t1'] - s['t0']) if probe(f"{J}/clips/{s['clip']}.mp4", 'stream=codec_name', 'a:0') else np.zeros(0)
        if len(x) > SR // 5: k = SR // 12; x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k); add(bed, x, L + int(s['t0'] * SR))
    add(mus, score(slug, dur, end_at), L); v = pcm(f'{J}/vo/vo.wav'); add(voice, v, L)
    rms = lambda x: float(np.sqrt(np.mean(x[np.abs(x) > 1e-3] ** 2))) if np.any(np.abs(x) > 1e-3) else 1.0
    env = np.convolve(np.abs(voice), np.ones(SR // 10) / (SR // 10), 'same'); duck = np.clip(env / (env.max() * .25), 0, 1)
    duck = np.convolve(duck, np.ones(SR // 5) / (SR // 5), 'same')
    ref = rms(voice); under = (mus / rms(mus) * ref * .2 * (1 - .45 * duck)) + (bed / rms(bed) * ref * .16 * (1 - .65 * duck) if bed.any() else 0)
    mix = voice + under; mix *= .85 / np.abs(mix).max()
    import wave
    w = wave.open(f'{O}/mix_raw.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype(np.int16).tobytes()); w.close()
    m = subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{O}/mix_raw.wav', '-af', 'pan=stereo|c0=c0|c1=c0,loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
    m = json.loads(m[m.rindex('{'):m.rindex('}') + 1])
    run('ffmpeg', '-v', 'error', '-y', '-i', f'{O}/mix_raw.wav', '-af', f"pan=stereo|c0=c0|c1=c0,loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true", '-ac', 2, '-ar', SR, f'{O}/mix.wav')
    # ---- delivery files ----
    D = f'{J}/final'; shutil.rmtree(D, ignore_errors=True); os.makedirs(D); T = j['title']; full = f'{D}/{T}.mp4'; cov = f'{D}/{T} – קאבר.jpg'; light = f'{D}/{T} – קל.mp4'
    shutil.copy(f'{O}/stills/t-1.00.jpg', cov); shutil.copy(f'{J}/caption.txt', f'{D}/{T} – כיתוב.txt')
    run('ffmpeg', '-v', 'error', '-y', '-loop', 1, '-framerate', fps, '-t', 1, '-i', cov, '-i', f'{O}/film.mp4', '-i', f'{O}/mix.wav', '-filter_complex',
        f'[0:v]fps={fps},settb=AVTB,format=yuv420p[c];[1:v]fps={fps},settb=AVTB,format=yuv420p[f];[c][f]xfade=transition=fade:duration=0.4:offset=0.6,format=yuv420p[v]',
        '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', 19, '-profile:v', 'high', '-c:a', 'aac', '-b:a', '160k', '-shortest', f'{O}/av.mp4')
    def attach(src, dst): run('ffmpeg', '-v', 'error', '-y', '-i', src, '-i', cov, '-map', 0, '-map', 1, '-c', 'copy', '-disposition:v:1', 'attached_pic', '-movflags', '+faststart', dst)
    attach(f'{O}/av.mp4', full)
    vk = int((6.5e6 - os.path.getsize(cov)) * 8 / 1000 / (dur + LEAD) * .97 - 96)
    for p in (1, 2):
        run('ffmpeg', '-v', 'error', '-y', '-i', f'{O}/av.mp4', '-vf', 'scale=720:-2', '-c:v', 'libx264', '-preset', 'slow', '-b:v', f'{vk}k', '-pass', p, '-passlogfile', f'{O}/2p',
            *(['-an', '-f', 'null', '/dev/null'] if p == 1 else ['-c:a', 'aac', '-b:a', '96k', f'{O}/light.mp4']))
    attach(f'{O}/light.mp4', light)
    ts = lambda x: f'{int(x // 3600):02}:{int(x % 3600 // 60):02}:{int(x % 60):02},{int(round(x % 1 * 1000)) % 1000:03}'
    i = 0; cue = []
    for c_ in ch: g = ws[i:i + c_]; i += c_; cue.append([g[0]['s'] + LEAD, g[-1]['e'] + LEAD + .2, ' '.join(x['w'] for x in g)])
    for a, b in zip(cue, cue[1:]): a[1] = min(a[1], b[0] - .02)   # two cues never overlap
    srt = [f'{k + 1}\n{ts(a)} --> {ts(b)}\n{t}\n' for k, (a, b, t) in enumerate(cue)]
    open(f'{D}/{T}.srt', 'w', encoding='utf-8').write('\n'.join(srt))
    # ---- gates ----
    bad = []
    r = subprocess.run([sys.executable, f'{HERE}/../engine/kreel/vo_noise.py', 'check', f'{O}/mix.wav'], capture_output=True, text=True); print(r.stdout.strip())
    if r.returncode: bad.append('white noise in the mix')
    lu = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{O}/mix.wav', '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr)[-1]); print(f'loudness {lu} LUFS')
    if abs(lu + 14) > 1: bad.append(f'loudness is {lu} LUFS, not -14')
    fz = subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{O}/film.mp4', '-t', str(end_at), '-vf', 'freezedetect=n=-60dB:d=0.35', '-an', '-f', 'null', '-'], capture_output=True, text=True).stderr
    fr = re.findall(r'freeze_start: ([\d.]+)', fz)
    if fr: bad.append('held picture at ' + ', '.join(fr))
    if dur - end_at < 3: bad.append('the logo is on screen for less than 3 seconds')
    if os.path.getsize(light) > 6.9e6: bad.append('the light file is over the Drive limit')
    if len(open(f'{J}/caption.txt', encoding='utf-8').read().strip()) < 120: bad.append('the caption is missing or too short')
    d = (20 * np.log10(ref / max(1e-9, rms(under[env > env.max() * .25]))))
    print(f'{dur + LEAD:.1f}s at {fps:g} fps, voice {d:.0f} dB above the bed, full {os.path.getsize(full) / 1e6:.1f} MB, light {os.path.getsize(light) / 1e6:.1f} MB')
    if d < 10: bad.append(f'the voice stands only {d:.0f} dB above the music')
    if bad: die('; '.join(bad))
    print('PASS. Now look at', f'{O}/sheet.jpg')

if __name__ == '__main__': main()
