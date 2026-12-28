#!/usr/bin/env python3
"""film_check.py film.mp4 [sheet.jpg] : what a machine can check before a person looks. Size, length, sound, cuts, held frames, flashes, and one sheet of frames.
Faces, hands and the number of people are for the eye: this script says nothing about them."""
import json, re, subprocess, sys
f = sys.argv[1]; sheet = sys.argv[2] if len(sys.argv) > 2 else f.rsplit('.', 1)[0] + '-sheet.jpg'
run = lambda *a: subprocess.run(a, capture_output=True, text=True)
p = json.loads(run('ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', f).stdout); v = next(s for s in p['streams'] if s['codec_type'] == 'video'); dur = float(p['format']['duration']); mb = int(p['format']['size']) / 1e6; bad = []
print(f"{v['width']}x{v['height']} {v['codec_name']} {v['pix_fmt']} {dur:.2f}s {mb:.2f} MB")
if any(s['codec_type'] == 'audio' for s in p['streams']): bad.append('has a sound track: lesson films are silent')
if mb > 3: bad.append('over 3 MB')
if v['pix_fmt'] != 'yuv420p': bad.append('pixel format will not play on every phone')
e = run('ffmpeg', '-hide_banner', '-i', f, '-vf', "freezedetect=n=0.0008:d=0.4,select='gt(scene,0.15)',showinfo", '-an', '-f', 'null', '-').stderr
cuts = [round(float(x), 2) for x in re.findall(r'pts_time:([\d.]+)', e)]; print('cuts at', cuts)
for a, d in zip(re.findall(r'freeze_start: ([\d.]+)', e), re.findall(r'freeze_duration: ([\d.]+)', e)): bad.append(f'held picture at {float(a):.2f}s for {float(d):.2f}s')
y = [float(x) for x in re.findall(r'YAVG=([\d.]+)', run('ffmpeg', '-hide_banner', '-i', f, '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-an', '-f', 'null', '-').stdout)]
fps = len(y) / dur; jump = [i / fps for i in range(1, len(y)) if abs(y[i] - y[i - 1]) > 20]
if any(sum(1 for b in jump if a <= b < a + 1) > 3 for a in jump): bad.append('flashes: more than three in one second')
run('ffmpeg', '-v', 'error', '-y', '-i', f, '-vf', f'fps={20 / dur:.4f},scale=480:-1,tile=5x4', '-frames:v', '1', '-q:v', '3', sheet); print('sheet:', sheet)
print('\n'.join('FAIL ' + b for b in bad) or 'OK. Now look at the sheet: faces, hands, number of people, the building work.'); sys.exit(1 if bad else 0)
