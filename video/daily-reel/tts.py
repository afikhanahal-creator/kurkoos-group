"""Nimrod's voice-over for the daily Shlomi reel, with a time for every word. The voice is always Nimrod (the owner,
2026-12-23): this script refuses any other ElevenLabs voice, also in a recording, and has no fallback voice.

    python3 video/daily-reel/tts.py --check                                    exit 0: the key works and Nimrod is there; 3: no key
    python3 video/daily-reel/tts.py --text script.txt --out <job>/vo           records through the ElevenLabs API
    python3 video/daily-reel/tts.py --text script.txt --out <job>/vo --audio nimrod.mp3    uses a recording the owner made

Writes <out>/vo.mp3 (as returned), <out>/vo.wav (48 kHz mono, sped up by --speed with atempo, pitch kept) and
<out>/words.json  {"words":[{"w","s","e"}], "duration", "voice", "model"}  with times on the sped-up wav.
The key comes from the network proxy (a network secret saved for api.elevenlabs.io), or ELEVENLABS_API_KEY; it is
never printed. Lines in script.txt are joined with spaces; ElevenLabs tags such as [pause] or <break time="0.5s"/> pass through.
Settings that matched the owner's Nimrod2 recordings: stability 0.5, similarity 0.75.
"""
import argparse, base64, difflib, json, os, re, subprocess, sys, urllib.error, urllib.request
try: sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); import ai_report  # noqa: E402,F401  counts the calls in the AI control center
except ImportError: pass

API = 'https://api.elevenlabs.io/v1'
HERE = os.path.dirname(os.path.abspath(__file__))

def call(path, body=None):
    h = {'Content-Type': 'application/json', 'xi-api-key': os.environ.get('ELEVENLABS_API_KEY', 'proxy-injects-the-key')}
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h,
                                 method='POST' if body is not None else 'GET')
    try:
        with urllib.request.urlopen(req, timeout=300) as r: return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code in (401, 403): print('NO KEY: ElevenLabs refused the request, no API key is saved for api.elevenlabs.io'); sys.exit(3)
        sys.exit(f'ElevenLabs {path.split("?")[0]}: HTTP {e.code} {e.read()[:300].decode("utf-8", "replace")}')

def find_voice(name):
    if not name.lower().startswith('nimrod'): sys.exit('the voice of these reels is Nimrod only')
    vs = [v for v in call('/voices').get('voices', []) if v['name'].lower().startswith('nimrod')]
    if not vs: sys.exit('no Nimrod voice in this ElevenLabs account')
    return next((v for v in vs if v['name'].lower().startswith(name.lower())), vs[0])

def check_recording(path, confirmed):
    """A recording must be Nimrod too. ElevenLabs writes the voice into the file name (ElevenLabs_<date>T<time>_<voice>_...)."""
    n = os.path.basename(path); m = re.search(r'ElevenLabs_[\d-]+T[\d_]+?_([^\W\d_][^_]*)_', n)
    if m and m.group(1).lower().startswith('nimrod'): return m.group(1)
    if m: sys.exit(f'this recording is in the voice {m.group(1)}, not Nimrod; ask the owner to record the script again with Nimrod')
    if not confirmed: sys.exit(f'the file name {n} does not say whose voice it is; ask the owner, and add --nimrod-confirmed only after they say it is Nimrod')
    return 'Nimrod (confirmed by the owner)'

def find_model(want):
    if want != 'auto': return want
    ms = call('/models')
    he = [m for m in ms if m.get('can_do_text_to_speech') and any(l.get('language_id') == 'he' for l in m.get('languages', []))]
    for key in ('v4', 'v3', 'multilingual_v2'):
        for m in he:
            if key in m['model_id']: return m['model_id']
    if he: return he[0]['model_id']
    sys.exit('no ElevenLabs model lists Hebrew')

def words_from(al, speed):
    ch, st, en = al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']
    out, cur = [], None
    for c, s, e in zip(ch, st, en):
        if c.isspace():
            if cur: out.append(cur); cur = None
            continue
        if cur is None: cur = {'w': c, 's': s, 'e': e}
        else: cur['w'] += c; cur['e'] = e
    if cur: out.append(cur)
    out = [w for w in out if not (w['w'].startswith('[') and w['w'].endswith(']')) and not w['w'].startswith('<')]
    for w in out: w['s'] = round(w['s'] / speed, 3); w['e'] = round(w['e'] / speed, 3)
    return out

def clean(w): return re.sub(r'[^\w]', '', re.sub(r'[\u0591-\u05C7]', '', w)).lower()

def script_words(text):
    return re.sub(r'<[^>]+>|\[[^\]]*\]', ' ', text).split()

def words_from_audio(text, wav):
    """The script's own words, timed by local Hebrew speech recognition of the recording."""
    try: from faster_whisper import WhisperModel
    except ImportError: sys.exit('run: pip install faster-whisper==1.2.1 (its Hebrew model comes from huggingface.co on first use)')
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', wav, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    m = WhisperModel('ivrit-ai/whisper-large-v3-turbo-ct2', device='cpu', compute_type='int8', revision='72ad623a37947395efcc3933132353790e5a12f5')
    segs, _ = m.transcribe(np.frombuffer(raw, np.float32), language='he', word_timestamps=True, beam_size=5)
    hw = [{'text': w.word.strip(), 'start': float(w.start), 'end': float(w.end)} for g in segs for w in (g.words or [])]
    if not hw: sys.exit('no speech was heard in the recording')
    sw = script_words(text); res = [None] * len(sw)
    sm = difflib.SequenceMatcher(None, [clean(x) for x in sw], [clean(x['text']) for x in hw], autojunk=False)
    print(f'recording vs script: {sm.ratio():.2f}')
    if sm.ratio() < .6: sys.exit('the recording does not match the script; heard: ' + ' '.join(x['text'] for x in hw))
    for tag, i0, i1, j0, j1 in sm.get_opcodes():
        if i1 == i0: continue
        if tag == 'equal':
            for k in range(i1 - i0): res[i0 + k] = (hw[j0 + k]['start'], hw[j0 + k]['end'])
        else:   # a word heard differently, or missed: share the span between its neighbours by letters
            s0 = hw[j0]['start'] if j1 > j0 else (hw[j0 - 1]['end'] if j0 else 0.0)
            e0 = hw[j1 - 1]['end'] if j1 > j0 else (hw[j0]['start'] if j0 < len(hw) else hw[-1]['end'])
            L = [max(1, len(clean(x))) for x in sw[i0:i1]]; t = s0
            for k, n in enumerate(L): u = t + (e0 - s0) * n / sum(L); res[i0 + k] = (t, u); t = u
    return [{'w': w, 's': round(a, 3), 'e': round(b, 3)} for w, (a, b) in zip(sw, res)]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true'); ap.add_argument('--text'); ap.add_argument('--out'); ap.add_argument('--audio'); ap.add_argument('--nimrod-confirmed', action='store_true')
    ap.add_argument('--voice', default='Nimrod2'); ap.add_argument('--model', default='auto')
    ap.add_argument('--speed', type=float, default=1.06)
    ap.add_argument('--stability', type=float, default=0.5); ap.add_argument('--similarity', type=float, default=0.75)
    a = ap.parse_args()
    if a.check: print('ready:', find_voice(a.voice)['name'], find_model(a.model)); return
    if not a.text or not a.out: ap.error('--text and --out are needed')
    text = ' '.join(l.strip() for l in open(a.text, encoding='utf-8') if l.strip())
    os.makedirs(a.out, exist_ok=True)
    wav = os.path.join(a.out, 'vo.wav')
    def tempo(src): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', f'atempo={a.speed}', '-ac', '1', '-ar', '48000', wav], check=True)
    if a.audio:
        name, model = check_recording(a.audio, a.nimrod_confirmed), 'owner recording'; tempo(a.audio)
        ws = words_from_audio(text, wav)
    else:
        v = find_voice(a.voice); name, model = v['name'], find_model(a.model)
        r = call(f'/text-to-speech/{v["voice_id"]}/with-timestamps?output_format=mp3_44100_128',
                 {'text': text, 'model_id': model, 'voice_settings': {'stability': a.stability, 'similarity_boost': a.similarity}})
        mp3 = os.path.join(a.out, 'vo.mp3'); open(mp3, 'wb').write(base64.b64decode(r['audio_base64'])); tempo(mp3)
        al = r.get('alignment') or r.get('normalized_alignment')
        ws = words_from(al, a.speed) if al else words_from_audio(text, wav)
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav],
                               capture_output=True, text=True).stdout)
    json.dump({'words': ws, 'duration': round(dur, 3), 'voice': name, 'model': model, 'speed': a.speed},
              open(os.path.join(a.out, 'words.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    noise = subprocess.run([sys.executable, os.path.join(HERE, '..', 'engine', 'kreel', 'vo_noise.py'), 'check', wav], capture_output=True, text=True)
    print(f'voice {name}, model {model}, {len(ws)} words, {dur:.2f}s;', (noise.stdout.strip().splitlines() or [''])[-1])
    if noise.returncode: sys.exit('noise in the voice-over: run vo_noise.py clean on the folder and check again')

if __name__ == '__main__':
    main()
