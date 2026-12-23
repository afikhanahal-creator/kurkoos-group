"""Optional Hebrew transcript (local Whisper) and a Hebrew letter -> mouth shape table.

Written Hebrew has no vowels, so letters only add consonant shapes that the sound alone misses
(lips closing on ב/מ/פ, teeth on lip for ו/פ as v/f, hiss for ס/ש/צ/ז, tongue for ל/ד/ת/נ).
Vowel shapes always come from the sound (audio.py). The table is editable per project.
"""
import re

from .config import WHISPER_MODELS

NIQQUD = re.compile(r'[֑-ׇ]')

# letter -> viseme. 'initial' entries apply when the letter opens a word (dagesh: plosive).
DEFAULT_MAP = {
    'ב': {'initial': 'MBP', 'other': 'FV'},   # b at the start, usually v inside a word
    'פ': {'initial': 'MBP', 'other': 'FV'},   # p / f
    'ף': 'FV', 'מ': 'MBP', 'ם': 'MBP',
    'ו': {'initial': 'FV', 'other': 'OO'},    # ve/u at the start, o/u as a vowel letter inside
    'ס': 'SZ', 'ש': 'SZ', 'ז': 'SZ', 'צ': 'SZ', 'ץ': 'SZ',
    'ל': 'L', 'ד': 'L', 'ת': 'L', 'ט': 'L', 'נ': 'L', 'ן': 'L',
    'י': 'EE',
    # א ה ע ח כ ך ק ג ר: the throat and the back of the mouth; the vowel around them decides the shape
}
VOWEL_LETTERS = set('אהוי')
_model = {}


def available():
    try:
        import faster_whisper  # noqa: F401
        return True
    except Exception:
        return False


def transcribe(audio_path, progress=None):
    """Words with start/end seconds, Hebrew, on the CPU (or GPU if present)."""
    from faster_whisper import WhisperModel
    if 'm' not in _model:
        err = None
        for name in WHISPER_MODELS:
            try:
                _model['m'] = WhisperModel(name, device='auto', compute_type='int8'); _model['name'] = name; break
            except Exception as e:
                err = e
        if 'm' not in _model: raise RuntimeError(f'no Whisper model could be loaded: {err}')
    import librosa   # decode here: faster-whisper's own decoder depends on a PyAV version
    y, _ = librosa.load(str(audio_path), sr=16000, mono=True)
    segs, _ = _model['m'].transcribe(y, language='he', word_timestamps=True, vad_filter=False, beam_size=5)
    words = []
    for s in segs:
        for w in s.words or []:
            t = w.word.strip()
            if t: words.append({'w': t, 's': round(w.start, 3), 'e': round(w.end, 3)})
        if progress: progress(int(s.end), None)
    return words, _model['name']


def letter_events(words, table=None):
    """(time, viseme, letter) for each letter that has a shape, spread evenly over its word."""
    table = table or DEFAULT_MAP; ev = []
    for w in words:
        letters = [c for c in NIQQUD.sub('', w['w']) if 'א' <= c <= 'ת']
        if not letters: continue
        dur = max(w['e'] - w['s'], .05); step = dur / len(letters)
        for i, c in enumerate(letters):
            m = table.get(c)
            if m is None: continue
            v = m if isinstance(m, str) else (m['initial'] if i == 0 else m['other'])
            if c in VOWEL_LETTERS and i == 0 and c != 'ו': continue    # א/ה/י opening a word carry no lip shape
            ev.append((w['s'] + (i + .5) * step, v, c))
    return ev


def merge(acoustic, events, rms, fps, lead_frames=1):
    """Lay the letter shapes over the sound-based track. Lip closures snap to the nearest energy dip,
    vowel letters only replace a vowel shape (never a closure or a hiss), nothing lands on silence."""
    out = list(acoustic); n = len(out)
    for t, v, c in events:
        f = int(round(t * fps)) - lead_frames
        if not 0 <= f < n or out[f] == 'REST': continue
        if v == 'MBP':
            lo, hi = max(0, f - 2), min(n, f + 3)
            f = lo + min(range(hi - lo), key=lambda k: rms[lo + k])
            for k in (f, f + 1):
                if k < n and out[k] != 'REST': out[k] = 'MBP'
        elif v in ('FV', 'SZ', 'L'):
            for k in (f, f + 1):
                if k < n and out[k] not in ('REST', 'MBP'): out[k] = v
        elif v in ('OO', 'EE', 'WQ'):
            if out[f] in ('AA', 'EE', 'OO', 'WQ'): out[f] = v
    return out
