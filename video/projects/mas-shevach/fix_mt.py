#!/usr/bin/env python3
"""After musetalk_shots.sh: rebuild the frames where MuseTalk lost the face and left the old mouth (a one-frame flash:
the owner's "גליצים", 2026-12-16). Uses MUSE LAB's fix (video/engine/lipsync/muselab.py): the nearest good MuseTalk
frames are moved onto the frame's head position by optical flow and laid into the base frame around the mouth.
  python3 fix_mt.py NAME [NAME ...]      (out/plates_mt/NAME in place; the originals stay in out/plates_mt_raw/NAME)"""
import sys
sys.path.insert(0, '../../engine/lipsync')
from muselab import fix_one
for n in sys.argv[1:]:
    fix_one('out/plates_v1/d5' if n == 'd5' else f'out/plates_smooth/{n}', f'out/plates_mt/{n}')
