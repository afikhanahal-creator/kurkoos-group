#!/usr/bin/env python3
"""Lip sync through a free public Hugging Face Space (gradio_client): input.mp4 + audio.wav -> output.mp4.

  pip install gradio_client
  python3 hf_space_lipsync.py --video input.mp4 --audio audio.wav --out output.mp4 [--space latentsync|wav2lip]

latentsync: fffiloni/LatentSync (ByteDance LatentSync, diffusion, 512 px mouth; ZeroGPU, free quota per visitor,
            set HF_TOKEN for a larger quota). Falls back to wav2lip when the Space errors or the quota runs out.
wav2lip:    manavisrani07/gradio-lipsync-wav2lip (Wav2Lip GAN on CPU, 96 px mouth, slow, blurry on big faces).
The files are uploaded to a public Space run by a third party: do not send private footage without the owner's OK.
Wav2Lip is non-commercial; check LatentSync's licence before a Kurkoos (commercial) video.
"""
import argparse, os, shutil, subprocess, sys, time
from gradio_client import Client, handle_file

SPACES = {
    'latentsync': ('fffiloni/LatentSync', lambda v, a: dict(input_video_path=handle_file(v), input_audio_path=handle_file(a),
                                                            api_name='/generate_lip_sync_video')),
    'wav2lip': ('manavisrani07/gradio-lipsync-wav2lip', lambda v, a: dict(video=handle_file(v), audio=handle_file(a), checkpoint='wav2lip_gan',
                                                                       no_smooth=0, resize_factor=1, pad_top=0, pad_bottom=10, pad_left=1, api_name='/generate')),
}

def result_path(r):
    if isinstance(r, (list, tuple)): r = r[0]
    if isinstance(r, dict): r = r.get('video') or r.get('value') or r.get('path')
    return r

def run(space, video, audio, out):
    name, args = SPACES[space]
    print(f'{space}: connecting to {name}', flush=True)
    tok = os.environ.get('HF_TOKEN')
    c = Client(name, verbose=False, **({'token': tok} if tok else {}))
    t0 = time.time()
    r = result_path(c.predict(**args(video, audio)))
    if not r or not os.path.exists(r): raise RuntimeError(f'no video in the result: {r!r}')
    shutil.copy(r, out)
    print(f'{space}: saved {out} in {time.time() - t0:.0f} s', flush=True)

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--video', default='input.mp4'); p.add_argument('--audio', default='audio.wav'); p.add_argument('--out', default='output.mp4')
    p.add_argument('--space', default='latentsync', choices=list(SPACES)); p.add_argument('--no-fallback', action='store_true')
    a = p.parse_args()
    order = [a.space] + ([] if a.no_fallback else [s for s in SPACES if s != a.space])
    for s in order:
        try:
            run(s, a.video, a.audio, a.out)
            subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'compact', a.out])
            return
        except Exception as e:
            print(f'{s}: failed: {str(e)[:400]}', file=sys.stderr)
    sys.exit('every Space failed')

if __name__ == '__main__': main()
