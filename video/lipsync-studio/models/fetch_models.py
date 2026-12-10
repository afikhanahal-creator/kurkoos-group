"""Downloads the two face models once into models/. Run: python models/fetch_models.py"""
import sys, urllib.request
from pathlib import Path

BASE = 'https://huggingface.co/facefusion/models-3.0.0/resolve/main/'
HERE = Path(__file__).resolve().parent
for name in ('yoloface_8n.onnx', '2dfan4.onnx'):
    dst = HERE / name
    if dst.exists() and dst.stat().st_size > 1_000_000:
        print('have', name); continue
    print('downloading', name); urllib.request.urlretrieve(BASE + name, dst)
    if dst.stat().st_size < 1_000_000: sys.exit(f'{name}: the download looks broken')
print('models ready in', HERE)
