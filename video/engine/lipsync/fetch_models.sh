#!/bin/bash
# Fetch the onnx models lipsync.py uses (about 400 MB) into $LIPSYNC_MODELS (default /home/user/models/lipsync),
# outside the repository. Needs: pip install onnxruntime opencv-python-headless librosa
D=${LIPSYNC_MODELS:-/home/user/models/lipsync}; mkdir -p $D
for f in yoloface_8n.onnx 2dfan4.onnx wav2lip_gan_96.onnx wav2lip_96.onnx; do
  [ -s $D/$f ] || curl -sL -o $D/$f https://huggingface.co/facefusion/models-3.0.0/resolve/main/$f
done
ls -la $D
