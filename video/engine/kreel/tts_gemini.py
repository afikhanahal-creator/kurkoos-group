"""Voiceover with Gemini TTS, the same voice as the earlier Kurkoos reels (Charon), one file per line.
    python3 video/engine/kreel/tts_gemini.py video/projects/<name>/script.json [--fresh]
script.json: {"lines": [{"id": "v01", "text": "..."}], "voice": "Charon", "model": "gemini-3.8-flash-tts"}
Writes vo/<id>.wav (48 kHz mono, silence trimmed) and vo/durations.json. Lines already made are kept unless --fresh.
The key comes from the environment's network secret for generativelanguage.googleapis.com (or GEMINI_API_KEY)."""
import base64, json, os, re, subprocess, sys, time, urllib.request, urllib.error, hashlib
try: sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); import ai_report  # noqa: E402,F401  counts the calls in the AI control center
except ImportError: pass
path = sys.argv[1]; DIR = os.path.dirname(os.path.abspath(path)); VO = os.path.join(DIR, 'vo'); os.makedirs(VO, exist_ok=True)
sc = json.load(open(path, encoding='utf-8'))
# spellings with nikud for words the voice reads wrong (from video/studio/pikuach/tts.py and new ones)
FIX = [('מקרקע', 'מִקַּרְקַע'), ('שכינתא', 'שְׁכִינְתָּא'), ('ראיתה', 'רָאִיתָה'), ('מטעם', 'מִטַּעַם'), ('ממ"ד', 'מָמָ"ד'),
       ('יוצקים', 'יוֹצְקִים'), ('הטפסנות', 'הַטַּפְסָנוּת'), ('מתקשה', 'מִתְקַשֶּׁה'), ('פרט אחר פרט', 'פְּרָט אַחַר פְּרָט')] + [tuple(x) for x in sc.get('fix', [])]
def fix(t):
    for a, b in FIX: t = t.replace(a, b)
    return t
def dur(p): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p]).decode())
def tts(text, model, voice):
    body = {'contents': [{'parts': [{'text': text}]}], 'generationConfig': {'responseModalities': ['AUDIO'],
            'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voice}}}}}
    key = os.environ.get('GEMINI_API_KEY', '')
    rq = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent', data=json.dumps(body).encode(),
                                headers={'Content-Type': 'application/json', **({'x-goog-api-key': key} if key else {})})
    for i in range(int(os.environ.get('TTS_TRIES', 8))):
        try: return base64.b64decode(json.load(urllib.request.urlopen(rq, timeout=300))['candidates'][0]['content']['parts'][0]['inlineData']['data'])
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 503) or i == int(os.environ.get('TTS_TRIES', 8)) - 1: raise
            print('retry', e.code, flush=True); time.sleep(int(os.environ.get('TTS_WAIT', 30)))
def strip_noise_tail(pcm, sr=24000):
    """The TTS answer ends with one or two bursts of white noise after the voice has gone quiet. They were the hiss
    heard on every cut. vo_noise.py removes them (the old rule here missed them when the pause before was short)."""
    import numpy as np
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from vo_noise import strip_burst
    x = np.frombuffer(pcm[:len(pcm) // 2 * 2], dtype='<i2').astype(np.float32) / 32768
    y, _ = strip_burst(x, sr)
    return (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()
model = sc.get('model', 'gemini-3.8-flash-tts'); voice = sc.get('voice', 'Charon'); style = sc.get('style', '')
out = {}
for ln in sc['lines']:
    wav = os.path.join(VO, f"{ln['id']}.wav"); tag = os.path.join(VO, f"{ln['id']}.txt")
    # a line can use another model of the same voice (model_by_line), for example when one model is rate limited
    model = sc.get('model_by_line', {}).get(ln['id'], sc.get('model', 'gemini-3.8-flash-tts'))
    text = fix(ln['text']); h = hashlib.sha1((model + voice + style + text).encode()).hexdigest()
    if '--fresh' in sys.argv or not os.path.exists(wav) or not os.path.exists(tag) or open(tag).read() != h:
        pcm = strip_noise_tail(tts((style + ' ' if style else '') + text, model, voice))
        raw = wav + '.pcm'; open(raw, 'wb').write(pcm)
        # trim leading and trailing silence, keep 40 ms before and 120 ms after the speech
        subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', raw, '-af',
                               'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.12,areverse',
                               '-ar', '48000', wav])
        os.remove(raw)
        # no white noise leaves this tool: a line that still has a burst is cleaned again, and refused if it stays
        from vo_noise import load, save, strip_burst as _sb, noise_events
        x = load(wav); y, cut = _sb(x, 48000)
        if cut: save(wav, y)
        ev = noise_events(load(wav), 48000)
        if ev: os.remove(wav); sys.exit(f"white noise left in {ln['id']} at {ev}: line not written")
        open(tag, 'w').write(h); print('voice', ln['id'], round(dur(wav), 2), flush=True)
    out[ln['id']] = round(dur(wav), 3)
json.dump(out, open(os.path.join(VO, 'durations.json'), 'w'), indent=1)
print('total', round(sum(out.values()), 2), 's of speech in', len(out), 'lines')
