"""Quality checks run while exporting, and the report shown before the file is handed over."""
import numpy as np

from . import track


class QA:
    def __init__(self, n_frames, fps, speech, rms, settings, measure_sync=True):
        self.n, self.fps, self.speech, self.rms, self.settings = n_frames, fps, speech, rms, settings
        self.applied = 0; self.kept = {}; self.outside = 0; self.outside_frames = []
        self.flicker = []; self.lost_in_speech = []; self.status = []
        self.measure = measure_sync; self.open_after = {}; self._box = None
        self._prev = None

    def frame(self, f, orig, out, mask, status, shape_changed):
        self.status.append(status)
        if status.startswith('applied'):
            self.applied += 1
        else:
            why = status.split(': ', 1)[-1]; self.kept[why] = self.kept.get(why, 0) + 1
            if f < len(self.speech) and self.speech[f] and why not in ('marked original',):
                self.lost_in_speech.append((f, why))
        # 1. nothing outside the mouth mask may change
        diff = np.any(out != orig, axis=2)
        if mask is not None:
            x0, y0, a = mask; h, w = a.shape
            diff[y0:y0 + h, x0:x0 + w] &= ~(a > 0)
        bad = int(diff.sum())
        if bad:
            self.outside += bad; self.outside_frames.append(f)
        # 2. flicker: the edited region changes much more between frames than the original did
        if mask is not None and self._prev is not None and self._prev[2] is not None and not shape_changed:
            x0, y0, a = mask; h, w = a.shape; m = a > .3
            if m.sum() > 50:
                po, pp = self._prev[0][y0:y0 + h, x0:x0 + w], self._prev[1][y0:y0 + h, x0:x0 + w]
                d_out = np.abs(out[y0:y0 + h, x0:x0 + w].astype(np.int16) - pp.astype(np.int16))[m].mean()
                d_org = np.abs(orig[y0:y0 + h, x0:x0 + w].astype(np.int16) - po.astype(np.int16))[m].mean()
                if d_out > 2 * d_org + 6: self.flicker.append(f)
        self._prev = (orig, out, mask)
        # 3. measured sync: re-detect the mouth on the output
        if self.measure and mask is not None and f < len(self.speech):
            o, self._box = track.measure_open(out, self._box)
            if o is not None: self.open_after[f] = o

    def report(self, entries, video_dur, audio_dur, audio_copied):
        fr = 1 / self.fps
        sync_after = sync_before = None
        fs = sorted(self.open_after)
        if len(fs) > 20:
            r = np.array([self.rms[f] for f in fs]); a = np.array([self.open_after[f] for f in fs])
            b = np.array([entries[f].get('open') or 0 for f in fs])
            sync_after = float(np.corrcoef(a, r)[0, 1]) if a.std() > 0 else 0.0
            sync_before = float(np.corrcoef(b, r)[0, 1]) if b.std() > 0 else 0.0
        mismatch = round(abs(video_dur - audio_dur) / fr, 1) if audio_dur else None
        checks = [
            {'name': 'pixels outside the mouth mask unchanged', 'ok': self.outside == 0,
             'detail': f'{self.outside} pixels changed outside the mask' + (f' on frames {self.outside_frames[:10]}' if self.outside else '')},
            {'name': 'every speaking frame edited', 'ok': len(self.lost_in_speech) <= .05 * max(1, sum(self.speech)),
             'detail': f'{len(self.lost_in_speech)} speaking frames kept original: ' +
                       ', '.join(f'{c}x {w}' for w, c in _count(w for _, w in self.lost_in_speech)),
             'frames': _ranges([f for f, _ in self.lost_in_speech])},
            {'name': 'audio and video lengths match', 'ok': mismatch is not None and mismatch <= 1,
             'detail': f'video {video_dur:.2f} s, voice {audio_dur:.2f} s ({mismatch} frames apart)'},
            {'name': 'no visible flicker', 'ok': len(self.flicker) <= 2,
             'detail': f'{len(self.flicker)} frames where the edited mouth jumps more than the original', 'frames': _ranges(self.flicker)},
        ]
        if sync_after is not None:
            checks.append({'name': 'measured lip sync (mouth opening vs voice loudness)', 'ok': sync_after >= .6,
                           'detail': f'{sync_after:.2f} after, {sync_before:.2f} before, on {len(fs)} frames re-detected in the output'})
        return {'frames': self.n, 'applied': self.applied, 'kept': self.kept, 'checks': checks,
                'audio_copied': audio_copied, 'sync_after': sync_after, 'sync_before': sync_before,
                'passed': all(c['ok'] for c in checks)}


def _count(it):
    d = {}
    for x in it: d[x] = d.get(x, 0) + 1
    return sorted(d.items(), key=lambda kv: -kv[1])


def _ranges(fs):
    out = []
    for f in fs:
        if out and f == out[-1][1] + 1: out[-1][1] = f
        else: out.append([f, f])
    return out[:50]
