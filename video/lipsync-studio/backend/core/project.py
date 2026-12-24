"""A project: the video, the voice, tracking, the shape track, the character profile and the exports."""
import json
import shutil
import threading
import time
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

from . import assets, audio, hebrew, media, track
from . import visemes as V
from .composite import Renderer
from .config import DEFAULT_SETTINGS, OUTPUTS, PROJECTS
from .qa import QA

POOL = ThreadPoolExecutor(max_workers=2)
JOBS = {}
_LOCK = threading.Lock()


class Job:
    def __init__(self, pid, kind):
        self.id, self.pid, self.kind = uuid.uuid4().hex[:8], pid, kind
        self.state, self.progress, self.message, self.result, self.started = 'running', 0.0, '', None, time.time()

    def step(self, msg, p=None):
        self.message = msg
        if p is not None: self.progress = max(0.0, min(1.0, p))

    def as_dict(self):
        return {k: getattr(self, k) for k in ('id', 'kind', 'state', 'progress', 'message', 'result', 'started')}


def start_job(pid, kind, fn, *args):
    with _LOCK:
        cur = JOBS.get(pid)
        if cur and cur.state == 'running': raise RuntimeError(f'"{cur.kind}" is still running')
        job = Job(pid, kind); JOBS[pid] = job

    def run():
        try:
            job.result = fn(job, *args); job.state, job.progress = 'done', 1.0
            job.message = job.message or 'done'
        except Exception as e:
            job.state, job.message = 'error', f'{e}'; traceback.print_exc()
    POOL.submit(run)
    return job


class Project:
    def __init__(self, pid):
        self.id = pid; self.dir = PROJECTS / pid
        if not (self.dir / 'project.json').exists(): raise FileNotFoundError(pid)
        self.data = json.loads((self.dir / 'project.json').read_text()); self._entries = None; self._audio = None

    # ---------- storage ----------
    @staticmethod
    def create(name, video_name, video_bytes_writer, audio_name=None, audio_writer=None):
        pid = time.strftime('%Y%m%d-%H%M%S-') + uuid.uuid4().hex[:4]; d = PROJECTS / pid; d.mkdir(parents=True)
        vext = (video_name.rsplit('.', 1)[-1] or 'mp4').lower(); vpath = d / f'video.{vext}'; video_bytes_writer(vpath)
        apath = None
        if audio_writer:
            aext = (audio_name.rsplit('.', 1)[-1] or 'wav').lower(); apath = d / f'voice.{aext}'; audio_writer(apath)
        data = {'id': pid, 'name': name or video_name.rsplit('.', 1)[0], 'video': vpath.name,
                'audio': apath.name if apath else None, 'created': time.time(), 'track_mode': 'landmarks', 'roi': None,
                'keyframes': [], 'transcript': None, 'settings': dict(DEFAULT_SETTINGS), 'phoneme_map': hebrew.DEFAULT_MAP,
                'analyzed': False, 'exports': []}
        (d / 'project.json').write_text(json.dumps(data, ensure_ascii=False, indent=1))
        return Project(pid)

    def save(self):
        (self.dir / 'project.json').write_text(json.dumps(self.data, ensure_ascii=False, indent=1))

    @property
    def video(self): return self.dir / self.data['video']

    @property
    def voice(self): return self.dir / self.data['audio'] if self.data.get('audio') else None

    @property
    def profile_dir(self): return self.dir / 'profile'

    def settings(self): return {**DEFAULT_SETTINGS, **self.data.get('settings', {})}

    def entries(self):
        if self._entries is None:
            p = self.dir / 'tracking.json'; self._entries = json.loads(p.read_text()) if p.exists() else []
        return self._entries

    def audio_rows(self):
        if self._audio is None:
            p = self.dir / 'audio.json'; self._audio = json.loads(p.read_text()) if p.exists() else None
        return self._audio

    def meta(self): return self.data.get('meta', {})

    # ---------- analysis ----------
    def analyze(self, job):
        s = self.settings()
        job.step('reading the video', .02)
        info = media.probe(self.video)
        if not info['video']: raise ValueError('no video stream in the file')
        if not self.voice:     # no separate voice: use the video's own sound
            if not info['audio']: raise ValueError('no voice: upload a WAV/MP3 or a video with sound')
            out = self.dir / 'voice.wav'
            import subprocess
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(self.video), '-vn', '-ac', '1', '-ar', '48000', str(out)], check=True)
            self.data['audio'] = out.name
        ainfo = media.probe(self.voice)['audio']
        info['video']['frames'] = media.count_frames(self.video)
        self.data['meta'] = info['video']; self.data['audio_meta'] = ainfo; self.save()
        job.step('making the preview copy', .06)
        media.make_proxy(self.video, self.dir / 'proxy.mp4', audio=self.voice, offset_ms=s['audio_offset_ms'])
        self.analyze_audio(job)
        job.step('tracking the mouth', .2)
        n = self.meta()['frames']
        entries = track.track_landmarks(media.iter_frames(self.video), s,
                                        progress=lambda i, t: job.step(f'tracking the mouth: frame {i}/{n}', .2 + .7 * i / max(n, 1)),
                                        total=n)
        self._set_entries(entries)
        job.step('looking for mouth shapes in the video', .92)
        self.refresh_suggestions(auto_fill=True)
        self.data['analyzed'] = True; self.save()
        ok = sum(e['ok'] for e in entries)
        return {'frames': n, 'tracked': ok}

    def analyze_audio(self, job=None):
        s = self.settings(); m = self.meta()
        if job: job.step('listening to the voice', .1)
        y = audio.load(self.voice, s['audio_offset_ms'])
        rows = audio.analyze(y, m['fps'], m['frames'], s['lead_frames'])
        sp = audio.speech_mask(rows)
        a = {'rows': rows, 'speech': sp.astype(int).tolist(), 'segments': audio.segments(sp, m['fps']),
             'peaks': media.waveform_peaks(y), 'duration': len(y) / audio.SR}
        (self.dir / 'audio.json').write_text(json.dumps(a)); self._audio = a
        self.rebuild_visemes()

    def rebuild_visemes(self, use_transcript=None):
        a = self.audio_rows(); s = self.settings(); m = self.meta()
        per = audio.acoustic_visemes(a['rows'])
        tr = self.data.get('transcript')
        if tr and (use_transcript is None or use_transcript):
            ev = hebrew.letter_events(tr['words'], self.data.get('phoneme_map'))
            per = hebrew.merge(per, ev, [r['rms'] for r in a['rows']], m['fps'], s['lead_frames'])
        self.data['keyframes'] = V.keyframes_from_frames(per, s['min_hold_frames']); self.save()
        return self.data['keyframes']

    def transcribe(self, job):
        job.step('transcribing the Hebrew voice (local Whisper)', .1)
        words, model = hebrew.transcribe(self.voice)
        off = self.settings()['audio_offset_ms'] / 1000
        for w in words: w['s'] = round(w['s'] + off, 3); w['e'] = round(w['e'] + off, 3)
        self.data['transcript'] = {'model': model, 'words': words}; self.save()
        self.rebuild_visemes(True)
        return {'words': len(words), 'model': model}

    def _set_entries(self, entries):
        (self.dir / 'tracking.json').write_text(json.dumps(entries)); self._entries = entries

    def refresh_suggestions(self, auto_fill=False):
        sugg = assets.suggest(self.entries())
        (self.dir / 'suggestions.json').write_text(json.dumps(sugg))
        if auto_fill:
            prof = assets.load(self.profile_dir)
            if not any(prof['visemes'].values()):
                assets.auto_fill(self.profile_dir, prof, sugg, lambda f: media.read_frame(self.video, f), self.entries(),
                                 self.settings(), source=self.id)
                assets.save(self.profile_dir, prof)
        return sugg

    def retrack(self, job, mode, frame=None, box=None):
        s = self.settings(); n = self.meta()['frames']
        if mode == 'roi':
            job.step('tracking your mouth box with optical flow', .1)
            entries = track.track_roi(media.iter_frames(self.video), int(frame), box, s,
                                      progress=lambda i, t: job.step(f'optical flow: frame {i}/{t}', .1 + .85 * i / max(t, 1)))
            self.data['roi'] = {'frame': int(frame), 'box': box}
        else:
            entries = track.track_landmarks(media.iter_frames(self.video), s,
                                            progress=lambda i, t: job.step(f'tracking: frame {i}/{n}', .05 + .9 * i / max(n, 1)), total=n)
        self.data['track_mode'] = mode; self._set_entries(entries); self.save()
        self.refresh_suggestions()
        return {'tracked': sum(e['ok'] for e in entries), 'frames': len(entries)}

    # ---------- rendering ----------
    def renderer(self):
        return Renderer(self.profile_dir, assets.load(self.profile_dir), self.entries(), self.data['keyframes'], self.settings())

    def frame_image(self, f, mode='proc', split=.5, width=720, overlay=False):
        img = media.read_frame(self.video, f)
        if img is None: raise IndexError(f)
        status = ''
        if mode in ('proc', 'split'):
            out, _, status = self.renderer().render(img, f)
            if mode == 'split':
                x = int(img.shape[1] * split); out = out.copy(); out[:, :x] = img[:, :x]
                cv2.line(out, (x, 0), (x, img.shape[0]), (255, 255, 255), max(2, img.shape[1] // 400))
        else:
            out = img
        if overlay and f < len(self.entries()) and self.entries()[f].get('poly'):
            e = self.entries()[f]; out = out.copy(); t = max(1, img.shape[1] // 500)
            cv2.polylines(out, [np.round(np.array(e['poly'])).astype(np.int32)], True, (0, 255, 255) if e['ok'] else (0, 0, 255), t)
            for p in e['anchors']: cv2.circle(out, tuple(np.round(p).astype(int)), 3 * t, (255, 0, 255), -1)
        k = width / out.shape[1]
        if k < 1: out = cv2.resize(out, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        return cv2.imencode('.jpg', out, [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tobytes(), status

    def _render_all(self, job, writer, scale=None, qa=None, label='rendering'):
        r = self.renderer(); n = self.meta()['frames']; prev_shape = None
        for f, img in enumerate(media.iter_frames(self.video)):
            out, mask, status = r.render(img, f)
            shape = r.shape_at(f)[1]
            if qa: qa.frame(f, img, out, mask, status, shape != prev_shape or r.shape_at(f)[0] is not None)
            prev_shape = shape
            if scale: out = cv2.resize(out, scale, interpolation=cv2.INTER_AREA)
            writer.write(out)
            if f % 15 == 0: job.step(f'{label}: frame {f}/{n}', f / max(n, 1) * .97)

    def preview(self, job):
        m = self.meta(); w = 540; h = int(round(m['height'] * w / m['width'] / 2)) * 2
        dst = self.dir / 'preview.mp4'; tmp = self.dir / 'preview.tmp.mp4'
        wr = media.FrameWriter(tmp, w, h, m['fps_rational'], audio=self.voice, audio_codec=None,
                               offset_ms=self.settings()['audio_offset_ms'], duration=m['frames'] / m['fps'], crf=23, preset='veryfast')
        self._render_all(job, wr, scale=(w, h), label='preview')
        wr.close(); shutil.move(tmp, dst)
        return {'url': f'/api/projects/{self.id}/media/preview.mp4?t={int(time.time())}'}

    def export(self, job, measure_sync=True):
        m = self.meta(); s = self.settings(); a = self.audio_rows()
        stamp = time.strftime('%Y%m%d-%H%M%S'); base = f'{self.data["name"]}_lipsync_{stamp}'.replace(' ', '_')
        dst = OUTPUTS / f'{base}.mp4'
        qa = QA(m['frames'], m['fps'], a['speech'], [r['rms'] for r in a['rows']], s, measure_sync)
        wr = media.FrameWriter(dst, m['width'], m['height'], m['fps_rational'], audio=self.voice,
                               audio_codec=(self.data.get('audio_meta') or {}).get('codec'),
                               offset_ms=s['audio_offset_ms'], duration=m['frames'] / m['fps'])
        self._render_all(job, wr, qa=qa, label='export (with quality checks)')
        job.step('encoding', .98); wr.close()
        rep = qa.report(self.entries(), m['frames'] / m['fps'], a['duration'], wr.audio_copied)
        rep['file'] = dst.name
        proj = {'format': 'ai-lipsync-studio/1', 'project': self.data, 'profile': assets.load(self.profile_dir),
                'report': rep, 'exported': stamp}
        (OUTPUTS / f'{base}.lsproj.json').write_text(json.dumps(proj, ensure_ascii=False, indent=1))
        (self.dir / 'report.json').write_text(json.dumps(rep, ensure_ascii=False, indent=1))
        self.data.setdefault('exports', []).append({'file': dst.name, 'project_file': f'{base}.lsproj.json', 'at': stamp,
                                                   'passed': rep['passed']}); self.save()
        return rep


def list_projects():
    out = []
    for d in sorted(PROJECTS.iterdir(), reverse=True):
        p = d / 'project.json'
        if p.exists():
            j = json.loads(p.read_text())
            out.append({'id': j['id'], 'name': j['name'], 'created': j['created'], 'analyzed': j.get('analyzed')})
    return out
