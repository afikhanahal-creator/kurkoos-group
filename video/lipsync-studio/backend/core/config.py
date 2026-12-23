"""Paths and defaults. Everything stays on this machine."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MODELS = Path(os.environ.get('LIPSYNC_STUDIO_MODELS', ROOT / 'models'))
PROJECTS = Path(os.environ.get('LIPSYNC_STUDIO_PROJECTS', ROOT / 'projects'))
OUTPUTS = Path(os.environ.get('LIPSYNC_STUDIO_OUTPUTS', ROOT / 'outputs'))
PROFILES = ROOT / 'assets' / 'profiles'
FRONTEND = ROOT / 'frontend' / 'dist'
for p in (MODELS, PROJECTS, OUTPUTS, PROFILES):
    p.mkdir(parents=True, exist_ok=True)

# Hebrew speech recognition, tried in this order; the first one that loads is used.
WHISPER_MODELS = [m for m in [os.environ.get('LIPSYNC_STUDIO_WHISPER'),
                              'ivrit-ai/whisper-large-v3-turbo-ct2', 'small'] if m]

DEFAULT_SETTINGS = {
    'transition_frames': 0,     # 0 = hard switch (cartoon standard); >0 = cross-fade frames
    'min_hold_frames': 2,       # a shape shorter than this is merged into its neighbour
    'lead_frames': 1,           # the mouth moves this many frames before the sound
    'audio_offset_ms': 0,       # positive: the voice starts later in the video
    'feather': 0.05,            # mask edge softness (inwards), share of the eye distance
    'color_match': 0.8,         # 0..1, match the pasted mouth to the frame's light
    'max_yaw_diff': 0.16,       # a mouth shot from another angle is not pasted
    'max_jaw_shift': 0.45,      # largest jaw move, share of the eye distance
    'variants': 3,              # automatic assets per main shape
    'min_confidence': 0.35,     # landmark confidence below this: the mouth is hidden
    'min_eye_px': 24,           # a face smaller than this is left alone
    'smooth': 2,                # landmark smoothing radius in frames
    'max_flow_gap': 6,          # frames a lost face is carried by optical flow
}
