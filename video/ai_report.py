"""Reports the paid AI calls of the video scripts to the AI control center (/admin?tab=ai, docs/ai-control/README.md).

    import ai_report      once, before the calls: every POST that urllib sends to the providers below is counted

Numbers only: the provider, the model, tokens or characters, the time it took. Never a script, a recording or a key.
The secret is AI_CONTROL_SECRET, else ~/.ai-control/config.json (the office computer). Without one nothing is sent.
A report that fails is dropped: the voice-over never waits more than 5 seconds for it and never fails because of it.
"""
import datetime, io, json, os, re, time, urllib.error, urllib.request
from urllib.parse import urlsplit

HOSTS = {'api.openai.com': 'openai', 'generativelanguage.googleapis.com': 'google', 'api.elevenlabs.io': 'elevenlabs',
         'api.deepgram.com': 'deepgram', 'api.groq.com': 'groq'}
JOB = 'KG-VIDEO-LOCAL'
_open = urllib.request.urlopen


def _config():
    try:
        with open(os.path.join(os.path.expanduser('~'), '.ai-control', 'config.json'), encoding='utf-8-sig') as f: c = json.load(f)
    except (OSError, ValueError): c = {}
    c = c if isinstance(c, dict) else {}
    url = os.environ.get('AI_CONTROL_URL') or c.get('url') or 'https://www.kurkoos-group.co.il'
    return url.rstrip('/'), (os.environ.get('AI_CONTROL_SECRET') or c.get('secret') or '').strip()


def event(url, sent, got=None, ms=0, error=None):
    """one call -> one event. sent: the request body, got: the answer's body. What the provider did not say stays out."""
    parts = urlsplit(url)
    def load(b):
        try: d = json.loads(b)
        except (ValueError, TypeError): d = None
        return d if isinstance(d, dict) else {}
    q, a = load(sent), load(got)
    in_path = re.search(r'/models/([^/:?]+)', parts.path)
    in_form = re.search(rb'name="model"\r?\n\r?\n([\w.\-]+)', sent) if isinstance(sent, bytes) else None
    in_query = re.search(r'(?:^|&)model=([\w.\-]+)', parts.query)
    model = q.get('model') or q.get('model_id') or (in_path or in_query or (None, None))[1] or (in_form[1].decode() if in_form else None)
    e = {'job': JOB, 'provider': HOSTS[parts.hostname], 'model': model, 'calls': 1, 'source': 'video', 'ms': round(ms),
         'feature': 'transcribe' if re.search('transcri|listen', parts.path) else 'voice',
         'at': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'status': 'error' if error else 'ok'}
    if error: e['error'] = error
    u = a.get('usageMetadata')
    if isinstance(u, dict):
        e['usage'] = {'input_tokens': u.get('promptTokenCount', 0), 'output_tokens': u.get('candidatesTokenCount', 0) + u.get('thoughtsTokenCount', 0)}
    elif not error and isinstance(q.get('input') or q.get('text'), str):
        e['units'], e['unit'] = len(q.get('input') or q['text']), 'char'
    return e


def send(e):
    url, secret = _config()
    if not secret: return False
    try:
        req = urllib.request.Request(url + '/api/ai-control', data=json.dumps({'action': 'ingest', 'events': [e]}).encode(),
                                     headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + secret, 'User-Agent': 'video-scripts'})
        with _open(req, timeout=5): return True
    except Exception: return False


class _Answer(io.BytesIO):
    """the answer, already read, for the script to read again"""
    def __init__(self, r, body):
        super().__init__(body)
        self.headers, self.status, self.url = r.headers, r.status, r.url
        self.code = r.status
    def info(self): return self.headers
    def getcode(self): return self.status
    def geturl(self): return self.url


def _report(*a, **k):
    try: send(event(*a, **k))
    except Exception: pass


def urlopen(req, data=None, *a, **k):
    url = req if isinstance(req, str) else req.full_url
    sent = data if data is not None else getattr(req, 'data', None)
    if sent is None or urlsplit(url).hostname not in HOSTS: return _open(req, data, *a, **k)
    t = time.time()
    try:
        with _open(req, data, *a, **k) as r: ans = _Answer(r, r.read())
    except Exception as e:
        _report(url, sent, ms=(time.time() - t) * 1000, error=str(e.code) if isinstance(e, urllib.error.HTTPError) else type(e).__name__)
        raise
    _report(url, sent, ans.getvalue(), (time.time() - t) * 1000)
    return ans


urllib.request.urlopen = urlopen
