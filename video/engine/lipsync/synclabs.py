#!/usr/bin/env python3
"""Sync Labs (sync.so) lip sync: redraw a video's mouth to match a Hebrew voice track.

  python3 synclabs.py --video shot.mp4 --audio line.wav --out shot_synced.mp4 [--model lipsync-2-pro] [--speaker x,y]

Local files go up through Sync Labs' asset upload (no public URL needed), then POST /v2/generate, poll
GET /v2/generate/{id}, download outputUrl. Key: $SYNC_API_KEY, or a network secret for api.sync.so in the cloud
environment (the proxy adds the x-api-key header; then any placeholder value works here).
Docs read 2026-12-09: https://sync.so/docs/api-reference
"""
import argparse, json, mimetypes, os, sys, time, urllib.request

API = 'https://api.sync.so'
KEY = os.environ.get('SYNC_API_KEY', 'set-by-proxy')

def call(method, path, body=None, timeout=60):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'x-api-key': KEY, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r: return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        sys.exit(f'{method} {path}: {e.code} {e.read().decode(errors="replace")[:500]}')

def upload(path, kind):
    ctype = mimetypes.guess_type(path)[0] or ('video/mp4' if kind == 'VIDEO' else 'audio/wav')
    size = os.path.getsize(path)
    u = call('POST', '/v2/assets/upload', {'fileName': os.path.basename(path), 'contentType': ctype, 'size': size})
    with open(path, 'rb') as f:   # raw bytes to the signed URL, without the API key
        urllib.request.urlopen(urllib.request.Request(u['uploadUrl'], data=f.read(), method='PUT', headers={'Content-Type': ctype}), timeout=600)
    a = call('POST', '/v2/assets', {'url': u['url'], 'type': kind, 'name': os.path.basename(path)})
    return a['id']

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--video', required=True); p.add_argument('--audio', required=True); p.add_argument('--out', required=True)
    p.add_argument('--model', default='lipsync-2', choices=['lipsync-2', 'lipsync-2-pro', 'sync-3'])
    p.add_argument('--sync-mode', default='cut_off', help='bounce | loop | cut_off | silence | remap')
    p.add_argument('--speaker', help='x,y pixel of the speaking face in the first frame, when several faces show')
    p.add_argument('--temperature', type=float, default=.6, help='mouth expressiveness 0-1 (not for sync-3)')
    a = p.parse_args()
    vid, aud = upload(a.video, 'VIDEO'), upload(a.audio, 'AUDIO')
    opts = {'sync_mode': a.sync_mode}
    if a.model != 'sync-3': opts['temperature'] = a.temperature
    opts['active_speaker_detection'] = {'auto_detect': True} if not a.speaker else {'auto_detect': False, 'frame_number': 0, 'coordinates': [float(v) for v in a.speaker.split(',')]}
    g = call('POST', '/v2/generate', {'model': a.model, 'input': [{'type': 'video', 'assetId': vid}, {'type': 'audio', 'assetId': aud}], 'options': opts,
                                       'outputFileName': os.path.splitext(os.path.basename(a.out))[0][:200]})
    print('job', g['id'], g['status'], flush=True)
    while True:
        s = call('GET', f"/v2/generate/{g['id']}?wait=true&timeout=10", timeout=30)
        if s['status'] in ('COMPLETED', 'NO_OP', 'FAILED', 'REJECTED'): break
        print(' ', s['status'], flush=True); time.sleep(2)
    if s['status'] in ('FAILED', 'REJECTED'): sys.exit(f"{s['status']}: {s.get('errorCode')} {s.get('error')}")
    if s['status'] == 'NO_OP': print('NO_OP: no frame was lip-synced (face not found?); the output is the input', file=sys.stderr)
    urllib.request.urlretrieve(s['outputUrl'], a.out)
    print('saved', a.out, s.get('outputDuration'))

if __name__ == '__main__': main()
