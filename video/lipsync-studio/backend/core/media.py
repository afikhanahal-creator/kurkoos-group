"""ffprobe / ffmpeg / OpenCV helpers."""
import json
import subprocess
from fractions import Fraction

import cv2
import numpy as np


def probe(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(path)],
                         capture_output=True, text=True, check=True).stdout
    d = json.loads(out)
    info = {'duration': float(d['format'].get('duration', 0) or 0), 'video': None, 'audio': None}
    for s in d['streams']:
        if s['codec_type'] == 'video' and info['video'] is None and s.get('disposition', {}).get('attached_pic', 0) == 0:
            fr = s.get('r_frame_rate') or s.get('avg_frame_rate') or '30/1'
            fps = float(Fraction(fr)) if fr != '0/0' else 30.0
            n = int(s.get('nb_frames') or 0) or int(round(float(s.get('duration') or info['duration']) * fps))
            info['video'] = {'width': int(s['width']), 'height': int(s['height']), 'fps': fps, 'fps_rational': fr,
                             'frames': n, 'codec': s.get('codec_name'),
                             'duration': float(s.get('duration') or info['duration'])}
        elif s['codec_type'] == 'audio' and info['audio'] is None:
            info['audio'] = {'codec': s.get('codec_name'), 'sample_rate': int(s.get('sample_rate') or 0),
                             'channels': int(s.get('channels') or 0),
                             'duration': float(s.get('duration') or info['duration'])}
    return info


def count_frames(path):
    cap = cv2.VideoCapture(str(path)); n = 0
    while cap.grab(): n += 1
    cap.release(); return n


def iter_frames(path):
    cap = cv2.VideoCapture(str(path))
    try:
        while True:
            ok, f = cap.read()
            if not ok: break
            yield f
    finally:
        cap.release()


def read_frame(path, idx):
    cap = cv2.VideoCapture(str(path))
    cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
    ok, f = cap.read(); cap.release()
    return f if ok else None


def make_proxy(src, dst, width=540, audio=None, offset_ms=0):
    """A small H.264 copy for the editor's player, with the chosen voice track."""
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', str(src)]
    if audio:
        cmd += _audio_input(audio, offset_ms) + ['-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-b:a', '160k']
    else:
        cmd += ['-an']
    cmd += ['-vf', f'scale={width}:-2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
            '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-shortest' if audio else '-sn', str(dst)]
    subprocess.run(cmd, check=True)


def _audio_input(audio, offset_ms):
    if offset_ms > 0:
        return ['-itsoffset', f'{offset_ms / 1000:.3f}', '-i', str(audio)]
    if offset_ms < 0:
        return ['-ss', f'{-offset_ms / 1000:.3f}', '-i', str(audio)]
    return ['-i', str(audio)]


def waveform_peaks(y, n=3000):
    if len(y) == 0: return []
    k = max(1, len(y) // n)
    m = y[:len(y) // k * k].reshape(-1, k)
    return np.stack([m.min(1), m.max(1)], 1).round(4).tolist()


class FrameWriter:
    """Raw BGR frames into ffmpeg: H.264 at the original size and frame rate, with the voice muxed in.
    The voice is copied untouched when its codec fits MP4 and no offset is set."""

    def __init__(self, dst, width, height, fps_rational, audio=None, audio_codec=None, offset_ms=0,
                 duration=None, crf=14, preset='slow'):
        cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{width}x{height}',
               '-framerate', fps_rational, '-i', '-']
        if audio:
            copy = audio_codec in ('aac', 'mp3', 'alac') and offset_ms == 0
            cmd += _audio_input(audio, offset_ms) + ['-map', '0:v:0', '-map', '1:a:0']
            cmd += ['-c:a', 'copy'] if copy else ['-c:a', 'aac', '-b:a', '320k']
            self.audio_copied = copy
        else:
            self.audio_copied = None
        cmd += ['-c:v', 'libx264', '-preset', preset, '-crf', str(crf), '-pix_fmt', 'yuv420p',
                '-r', fps_rational, '-movflags', '+faststart']
        if duration: cmd += ['-t', f'{duration:.3f}']
        cmd += [str(dst)]
        self.p = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    def write(self, frame):
        self.p.stdin.write(np.ascontiguousarray(frame).tobytes())

    def close(self):
        self.p.stdin.close()
        if self.p.wait() != 0: raise RuntimeError('ffmpeg failed while writing the video')
