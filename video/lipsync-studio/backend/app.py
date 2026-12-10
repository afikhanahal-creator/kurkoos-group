"""AI LipSync Studio: local API + the built editor.  Run:  python -m uvicorn app:app --port 8765  (from backend/)"""
import json
import shutil
import sys
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

sys.path.insert(0, str(Path(__file__).parent))
from core import assets, engines, hebrew, media, track  # noqa: E402
from core import visemes as V  # noqa: E402
from core.config import FRONTEND, OUTPUTS, PROFILES  # noqa: E402
from core.project import JOBS, Project, list_projects, start_job  # noqa: E402

app = FastAPI(title='AI LipSync Studio')


def P(pid):
    try:
        return Project(pid)
    except FileNotFoundError:
        raise HTTPException(404, 'no such project')


def _writer(up: UploadFile):
    def w(path):
        with open(path, 'wb') as f: shutil.copyfileobj(up.file, f, 1 << 20)
    return w


def _job(pid, kind, fn, *a):
    try:
        return start_job(pid, kind, fn, *a).as_dict()
    except RuntimeError as e:
        raise HTTPException(409, str(e))


# ---------- environment ----------
@app.get('/api/health')
def health():
    return {'models': track.models_ready(), 'gpu': engines.gpu(), 'whisper': hebrew.available(),
            'engines': engines.list_engines(), 'visemes': V.VISEMES}


# ---------- projects ----------
@app.get('/api/projects')
def projects(): return list_projects()


@app.post('/api/projects')
def create(video: UploadFile = File(...), voice: UploadFile | None = File(None), name: str = Form('')):
    p = Project.create(name, video.filename or 'video.mp4', _writer(video),
                       voice.filename if voice else None, _writer(voice) if voice else None)
    _job(p.id, 'analyze', p.analyze)
    return {'id': p.id}


@app.get('/api/projects/{pid}')
def get(pid: str):
    p = P(pid); j = JOBS.get(pid)
    return {**p.data, 'job': j.as_dict() if j else None}


@app.delete('/api/projects/{pid}')
def delete(pid: str):
    p = P(pid); shutil.rmtree(p.dir); return {'deleted': pid}


@app.get('/api/projects/{pid}/job')
def job(pid: str):
    j = JOBS.get(pid); return j.as_dict() if j else None


@app.get('/api/projects/{pid}/tracking')
def tracking(pid: str):
    """Compact: per frame [ok, cx, cy, eye, open, why]."""
    return [[int(e['ok']), *(e.get('center') or [None, None]), round(e.get('eye') or 0, 1),
             round(e['open'], 4) if e.get('open') is not None else None, e.get('why', '')] for e in P(pid).entries()]


@app.get('/api/projects/{pid}/audio')
def audio(pid: str):
    a = P(pid).audio_rows()
    if not a: raise HTTPException(404, 'not analysed yet')
    return {'peaks': a['peaks'], 'speech': a['speech'], 'segments': a['segments'], 'duration': a['duration'],
            'rms': [round(r['rms'], 1) for r in a['rows']]}


@app.get('/api/projects/{pid}/frame/{f}')
def frame(pid: str, f: int, mode: str = 'proc', split: float = .5, w: int = 720, overlay: int = 0):
    try:
        jpg, status = P(pid).frame_image(f, mode, split, w, bool(overlay))
    except IndexError:
        raise HTTPException(404, 'no such frame')
    return Response(jpg, media_type='image/jpeg', headers={'X-Status': status.encode('ascii', 'replace').decode(),
                                                           'Cache-Control': 'no-store'})


@app.get('/api/projects/{pid}/media/{name}')
def media_file(pid: str, name: str):
    p = P(pid)
    allowed = {'proxy.mp4', 'preview.mp4', 'musetalk.mp4', p.data['video'], p.data.get('audio')}
    if name not in allowed or not (p.dir / name).exists(): raise HTTPException(404)
    return FileResponse(p.dir / name)


# ---------- settings, shapes, transcript ----------
@app.put('/api/projects/{pid}/settings')
def settings(pid: str, body: dict):
    p = P(pid); old = p.settings(); p.data['settings'] = {**old, **body}; p.save()
    if any(old.get(k) != p.data['settings'].get(k) for k in ('lead_frames', 'audio_offset_ms')):
        p.analyze_audio()
        from core import media as M
        M.make_proxy(p.video, p.dir / 'proxy.mp4', audio=p.voice, offset_ms=p.settings()['audio_offset_ms'])
    elif old.get('min_hold_frames') != p.data['settings'].get('min_hold_frames'):
        p.rebuild_visemes()
    return p.data


@app.put('/api/projects/{pid}/keyframes')
def keyframes(pid: str, body: dict):
    p = P(pid); keys = body.get('keyframes', [])
    bad = [k for k in keys if k.get('v') not in V.IDS]
    if bad: raise HTTPException(400, f'unknown shapes: {bad[:3]}')
    p.data['keyframes'] = sorted([{'f': int(k['f']), 'v': k['v']} for k in keys], key=lambda k: k['f']); p.save()
    return {'keyframes': p.data['keyframes']}


@app.post('/api/projects/{pid}/visemes/auto')
def auto_visemes(pid: str, use_transcript: bool = True):
    return {'keyframes': P(pid).rebuild_visemes(use_transcript)}


@app.post('/api/projects/{pid}/transcribe')
def transcribe(pid: str):
    if not hebrew.available(): raise HTTPException(400, 'faster-whisper is not installed')
    p = P(pid); return _job(pid, 'transcribe', p.transcribe)


@app.put('/api/projects/{pid}/transcript')
def put_transcript(pid: str, body: dict):
    p = P(pid); tr = p.data.get('transcript') or {'model': 'manual'}
    tr['words'] = [{'w': w['w'], 's': float(w['s']), 'e': float(w['e'])} for w in body.get('words', [])]
    p.data['transcript'] = tr; p.save()
    return {'keyframes': p.rebuild_visemes(True)}


@app.put('/api/projects/{pid}/phoneme-map')
def phoneme_map(pid: str, body: dict):
    p = P(pid); p.data['phoneme_map'] = body; p.save(); return {'keyframes': p.rebuild_visemes()}


# ---------- tracking ----------
@app.post('/api/projects/{pid}/track')
def retrack(pid: str, body: dict):
    p = P(pid); mode = body.get('mode', 'landmarks')
    if mode == 'roi':
        if body.get('frame') is None or not body.get('box'): raise HTTPException(400, 'frame and box are needed')
        return _job(pid, 'track', p.retrack, 'roi', int(body['frame']), [float(v) for v in body['box']])
    return _job(pid, 'track', p.retrack, 'landmarks')


@app.get('/api/projects/{pid}/suggestions')
def suggestions(pid: str):
    f = P(pid).dir / 'suggestions.json'
    return json.loads(f.read_text()) if f.exists() else {}


# ---------- profile ----------
@app.get('/api/projects/{pid}/profile')
def profile(pid: str): return assets.load(P(pid).profile_dir)


@app.post('/api/projects/{pid}/profile/crop')
def crop(pid: str, body: dict):
    p = P(pid); f = int(body['frame']); v = body['viseme']
    if v not in V.IDS or v == 'ORIG': raise HTTPException(400, 'unknown shape')
    img = media.read_frame(p.video, f)
    if img is None or f >= len(p.entries()): raise HTTPException(404, 'no such frame')
    prof = assets.load(p.profile_dir); p.profile_dir.mkdir(exist_ok=True)
    try:
        assets.crop(p.profile_dir, prof, img, p.entries()[f], v, f, p.settings(), source=pid, replace=bool(body.get('replace')))
    except ValueError as e:
        raise HTTPException(400, str(e))
    assets.save(p.profile_dir, prof); return prof


@app.post('/api/projects/{pid}/profile/upload')
def upload(pid: str, viseme: str = Form(...), file: UploadFile = File(...)):
    p = P(pid); prof = assets.load(p.profile_dir); p.profile_dir.mkdir(exist_ok=True)
    try:
        assets.add_png(p.profile_dir, prof, file.file.read(), viseme)
    except ValueError as e:
        raise HTTPException(400, str(e))
    assets.save(p.profile_dir, prof); return prof


@app.delete('/api/projects/{pid}/profile/{viseme}/{idx}')
def remove_asset(pid: str, viseme: str, idx: int):
    p = P(pid); prof = assets.load(p.profile_dir); items = prof['visemes'].get(viseme, [])
    if not 0 <= idx < len(items): raise HTTPException(404)
    it = items.pop(idx); (p.profile_dir / it['file']).unlink(missing_ok=True)
    assets.save(p.profile_dir, prof); return prof


@app.put('/api/projects/{pid}/profile/adjust')
def adjust(pid: str, body: dict):
    p = P(pid); prof = assets.load(p.profile_dir); prof['adjust'] = body; assets.save(p.profile_dir, prof); return prof


@app.get('/api/projects/{pid}/profile/asset/{name}')
def asset_file(pid: str, name: str):
    f = P(pid).profile_dir / Path(name).name
    if not f.exists(): raise HTTPException(404)
    return FileResponse(f, headers={'Cache-Control': 'no-store'})


@app.get('/api/profiles')
def profiles(): return assets.list_saved()


@app.post('/api/projects/{pid}/profile/save-as')
def save_as(pid: str, body: dict):
    p = P(pid); return {'id': assets.save_as(p.profile_dir, assets.load(p.profile_dir), body.get('name', 'character'))}


@app.post('/api/projects/{pid}/profile/load')
def load_profile(pid: str, body: dict):
    p = P(pid)
    try:
        return assets.load_saved(p.profile_dir, body['id'])
    except FileNotFoundError:
        raise HTTPException(404, 'no such profile')


# ---------- preview, export, engines ----------
@app.post('/api/projects/{pid}/preview')
def preview(pid: str):
    p = P(pid); return _job(pid, 'preview', p.preview)


@app.post('/api/projects/{pid}/export')
def export(pid: str, measure_sync: bool = True):
    p = P(pid); return _job(pid, 'export', p.export, measure_sync)


@app.get('/api/projects/{pid}/report')
def report(pid: str):
    f = P(pid).dir / 'report.json'
    if not f.exists(): raise HTTPException(404, 'no export yet')
    return json.loads(f.read_text())


@app.get('/api/outputs/{name}')
def output(name: str):
    f = OUTPUTS / Path(name).name
    if not f.exists(): raise HTTPException(404)
    return FileResponse(f, filename=f.name)


@app.get('/api/engines')
def engine_list(): return engines.list_engines()


@app.post('/api/projects/{pid}/engines/evaluate')
def evaluate(pid: str, file: UploadFile = File(...)):
    """Check an AI lip-sync result (MuseTalk, LatentSync, Wav2Lip...) against the original."""
    p = P(pid); dst = p.dir / 'ai_result.mp4'; _writer(file)(dst)
    return engines.evaluate(p.video, dst, p.entries())


@app.post('/api/projects/{pid}/engines/musetalk')
def musetalk(pid: str):
    e = next(x for x in engines.list_engines() if x['id'] == 'musetalk')
    if not e['available']: raise HTTPException(400, f'MuseTalk is not available here: {e["reason"]}')
    p = P(pid)

    def run(job):
        job.step('MuseTalk running locally', .1)
        out = engines.run_musetalk(p.video, p.voice, p.dir / 'musetalk', p.data['meta']['fps'])
        shutil.copy(out, p.dir / 'musetalk.mp4')
        job.step('checking the result against the original', .9)
        return {'url': f'/api/projects/{pid}/media/musetalk.mp4', **engines.evaluate(p.video, out, p.entries())}
    return _job(pid, 'musetalk', run)


@app.exception_handler(Exception)
async def errors(_, exc):
    return JSONResponse({'detail': str(exc)}, status_code=500)


if FRONTEND.exists():
    app.mount('/', StaticFiles(directory=FRONTEND, html=True), name='ui')
