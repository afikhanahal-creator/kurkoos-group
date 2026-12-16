#!/bin/bash
# Optional: MuseTalk 1.5 (github.com/TMElyralab/MuseTalk, MIT code) in models/musetalk with its own Python 3.11
# environment. About 4.5 GB of weights. Runs on the CPU (slow: ~3 min per second of video) or a CUDA GPU.
# Needs uv (https://docs.astral.sh/uv/) and FFmpeg. For a CUDA GPU, replace the torch index URL with .../whl/cu118.
set -e
cd "$(dirname "$0")/../models"
[ -d musetalk ] || git clone --depth 1 https://github.com/TMElyralab/MuseTalk musetalk
cd musetalk
uv venv -p 3.11 .venv
P=.venv/bin/python
uv pip install -p $P torch==2.1.2 torchvision==0.16.2 torchaudio==2.1.2 --index-url https://download.pytorch.org/whl/cpu
uv pip install -p $P "numpy<2" diffusers==0.30.2 accelerate==0.28.0 transformers==4.39.2 huggingface_hub==0.30.2 \
  opencv-python==4.9.0.80 soundfile librosa==0.11.0 einops omegaconf ffmpeg-python "imageio[ffmpeg]" gdown requests \
  pip wheel "setuptools<70"
uv pip install -p $P mmengine "mmcv==2.1.0" -f https://download.openmmlab.com/mmcv/dist/cpu/torch2.1/index.html
uv pip install -p $P --no-build-isolation chumpy
uv pip install -p $P "mmdet==3.2.0" "mmpose==1.3.2"
mkdir -p models/{musetalkV15,dwpose,face-parse-bisent,sd-vae,whisper,syncnet}
$P - <<'PY'
from huggingface_hub import hf_hub_download as d
for repo, files, sub in [('TMElyralab/MuseTalk', ['musetalk/musetalk.json', 'musetalkV15/musetalk.json', 'musetalkV15/unet.pth'], ''),
                         ('stabilityai/sd-vae-ft-mse', ['config.json', 'diffusion_pytorch_model.bin'], 'sd-vae'),
                         ('openai/whisper-tiny', ['config.json', 'pytorch_model.bin', 'preprocessor_config.json'], 'whisper'),
                         ('yzd-v/DWPose', ['dw-ll_ucoco_384.pth'], 'dwpose'),
                         ('ByteDance/LatentSync', ['latentsync_syncnet.pt'], 'syncnet')]:   # MUSE LAB's SyncNet measure (1.5 GB)
    for f in files: d(repo, f, local_dir='models/' + sub if sub else 'models')
PY
[ -f models/face-parse-bisent/79999_iter.pth ] || .venv/bin/gdown 154JgKpzCPW82qINcVieuPH3fZ2e0P812 -O models/face-parse-bisent/79999_iter.pth
[ -f models/face-parse-bisent/resnet18-5c106cde.pth ] || curl -L https://download.pytorch.org/models/resnet18-5c106cde.pth -o models/face-parse-bisent/resnet18-5c106cde.pth
# MUSE LAB patch: a frame where the face is lost keeps its picture and the output never ends early (see muse-lab skill)
grep -q "keep one latent per frame" scripts/inference.py || (cd ../.. && cp models/musetalk/scripts/inference.py models/musetalk/scripts/inference.py.orig && patch -p0 --forward models/musetalk/scripts/inference.py < install/musetalk_inference.patch)
echo "MuseTalk ready: the studio lists it under Engines; check with: python3 video/engine/lipsync/muselab.py doctor"
