#!/usr/bin/env python3
"""SyncNet lip-sync measure for MUSE LAB: does the mouth say what the voice says, and how many frames off is it?

  python3 syncscore.py --frames DIR --audio VO.wav --start T0 [--fps 30] [--json out.json]

Unlike `lipsync.py score` (mouth opening vs loudness, which a correct per-syllable mouth fails), this asks a trained
audio-visual sync network: LatentSync's StableSyncNet (models/syncnet/latentsync_syncnet.pt in the MuseTalk checkout,
the network MuseTalk 1.5 was trained against). For every 16-frame window (25 fps) it compares the lower face with the
voice at offsets of -6..+6 frames and prints:
  sync    mean audio-visual similarity at offset 0 (higher = the mouth matches the sound)
  best    the offset with the highest similarity, in 25 fps frames. +N: the picture is N frames AHEAD of the voice
          (frame k shows the sound heard N frames later): feed MuseTalk a voice slice that starts N/25 s earlier
          (muselab --audio-shift), or delay the mouth (muselab shift). -N: the mouth is late.
  conf    best similarity minus the median over all offsets (how clearly the mouth is tied to this voice)
Measured on real speech the network gives ~0.3-0.7 at the true offset; read the numbers as a comparison between
versions of the same shot, not as an absolute pass mark.

Runs in two steps: face crops with lipsync.py's detector and landmarks (system Python), then the network in
MuseTalk's own environment (torch), which this script calls on itself with --net.
"""
import argparse, glob, json, os, subprocess, sys, tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
MT = os.environ.get('MUSETALK_DIR', os.path.join(REPO, 'video/lipsync-studio/models/musetalk'))
OFFS = list(range(-6, 7))


def crops(frames_dir, fps):
    """Lower half of a MuseTalk-style face crop (nose to chin, landmark width), 128x256, resampled to 25 fps."""
    import cv2
    sys.path.insert(0, HERE)
    import lipsync
    fs = sorted(glob.glob(os.path.join(frames_dir, '*.jpg')))
    n25 = int(len(fs) / fps * 25)
    idx = [min(len(fs) - 1, int(round(j / 25 * fps))) for j in range(n25)]
    imgs = [cv2.imread(fs[i]) for i in sorted(set(idx))]
    pos = {i: k for k, i in enumerate(sorted(set(idx)))}
    boxes, lms = lipsync.track(imgs, None)
    if boxes is None: sys.exit('no face found')
    out = []
    for j in range(n25):
        img, lm = imgs[pos[idx[j]]], lms[pos[idx[j]]]
        nose, chin = lm[29], lm[:, 1].max()
        top = nose[1] - (chin - nose[1]); x0, x1 = lm[:, 0].min(), lm[:, 0].max()
        h, w = img.shape[:2]
        y0, y1 = int(max(0, top)), int(min(h, chin + 10)); x0, x1 = int(max(0, x0)), int(min(w, x1))
        face = cv2.resize(img[y0:y1, x0:x1], (256, 256), interpolation=cv2.INTER_LANCZOS4)
        out.append(cv2.cvtColor(face[128:], cv2.COLOR_BGR2RGB))
    return np.stack(out)


def net(npz, wav, start, dur):
    import torch
    from omegaconf import OmegaConf
    sys.path.insert(0, MT)
    from musetalk.models.syncnet import SyncNet
    from musetalk.data import audio as au
    import librosa
    cfg = OmegaConf.load(os.path.join(MT, 'configs/training/syncnet.yaml'))
    m = SyncNet(OmegaConf.to_container(cfg.model))
    ck = torch.load(os.path.join(MT, 'models/syncnet/latentsync_syncnet.pt'), map_location='cpu')
    m.load_state_dict(ck['state_dict']); m.eval()
    v = np.load(npz)['v']                              # (N, 128, 256, 3) uint8, 25 fps
    pad = .4
    y, _ = librosa.load(wav, sr=16000, mono=True, offset=max(0, start - pad), duration=dur + 2 * pad)
    lead = int(round(min(pad, start) * 16000)); y = np.concatenate([np.zeros(int(pad * 16000) - lead), y])
    mel = au.melspectrogram(y)                          # (80, T) at 80 per second, T=0 at start - pad
    x = torch.from_numpy(v).float().div(127.5).sub(1).permute(0, 3, 1, 2)   # (N, 3, 128, 256)
    N = x.shape[0]; starts = list(range(0, N - 16 + 1, 2))
    with torch.no_grad():
        ve = torch.cat([m.get_image_embed(x[s:s + 16].reshape(1, 48, 128, 256)) for s in starts])
        sims = {}
        for o in OFFS:
            A = []
            for s in starts:
                a0 = int(80 * ((s + o) / 25 + pad))
                seg = mel[:, a0:a0 + 52]
                if a0 < 0 or seg.shape[1] < 52: seg = np.pad(mel, ((0, 0), (max(0, -a0), 60)), mode='edge')[:, max(0, a0):max(0, a0) + 52]
                A.append(torch.from_numpy(seg.copy()).float()[None, None])
            ae = m.get_audio_embed(torch.cat(A))
            sims[o] = torch.nn.functional.cosine_similarity(ve, ae).numpy()
    mean = {o: float(sims[o].mean()) for o in OFFS}
    best = max(OFFS, key=lambda o: mean[o])
    return {'windows': len(starts), 'sync': round(mean[0], 3), 'best_offset': best, 'best': round(mean[best], 3),
            'conf': round(mean[best] - float(np.median(list(mean.values()))), 3),
            'curve': {o: round(mean[o], 3) for o in OFFS}}


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--frames'); p.add_argument('--audio'); p.add_argument('--start', type=float, default=0)
    p.add_argument('--fps', type=float, default=30); p.add_argument('--json')
    p.add_argument('--net', help=argparse.SUPPRESS); p.add_argument('--dur', type=float, help=argparse.SUPPRESS)
    a = p.parse_args()
    if a.net:
        print(json.dumps(net(a.net, a.audio, a.start, a.dur))); sys.exit()
    v = crops(a.frames, a.fps)
    tmp = tempfile.NamedTemporaryFile(suffix='.npz', delete=False).name
    np.savez(tmp, v=v)
    py = os.environ.get('MUSETALK_PYTHON') or os.path.join(MT, '.venv/bin/python')
    r = subprocess.run([py, os.path.abspath(__file__), '--net', tmp, '--audio', os.path.abspath(a.audio),
                        '--start', str(a.start), '--dur', str(len(v) / 25)], capture_output=True, text=True)
    os.unlink(tmp)
    if r.returncode: sys.exit(r.stderr[-1500:])
    res = json.loads(r.stdout.strip().splitlines()[-1])
    name = os.path.basename(os.path.normpath(a.frames))
    print(f"{name}: sync {res['sync']:.3f}  best offset {res['best_offset']:+d} ({res['best']:.3f})  conf {res['conf']:.3f}")
    if a.json: json.dump(res, open(a.json, 'w'))
