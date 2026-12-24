"""The ten mouth shapes, their fallbacks, and the keyframe track."""

VISEMES = [
    {'id': 'REST', 'name': 'Rest', 'he': 'מנוחה, פה סגור', 'color': '#64748b'},
    {'id': 'AA', 'name': 'AA', 'he': 'פה פתוח לרווחה (א)', 'color': '#ef4444'},
    {'id': 'EE', 'name': 'EE', 'he': 'חיוך מתוח (אי, אֶ)', 'color': '#f59e0b'},
    {'id': 'OO', 'name': 'OO', 'he': 'שפתיים עגולות (אוֹ)', 'color': '#10b981'},
    {'id': 'FV', 'name': 'FV', 'he': 'שיניים על שפה תחתונה (ו, פ)', 'color': '#06b6d4'},
    {'id': 'MBP', 'name': 'MBP', 'he': 'שפתיים סגורות (ב, מ, פ)', 'color': '#8b5cf6'},
    {'id': 'L', 'name': 'L', 'he': 'לשון מאחורי השיניים (ל, ד, ת, נ)', 'color': '#ec4899'},
    {'id': 'TH', 'name': 'TH', 'he': 'לשון נראית', 'color': '#a3e635'},
    {'id': 'SZ', 'name': 'SZ', 'he': 'פה צר, שיניים (ס, ש, צ, ז)', 'color': '#3b82f6'},
    {'id': 'WQ', 'name': 'WQ', 'he': 'עגול וצר (אוּ)', 'color': '#14b8a6'},
]
IDS = [v['id'] for v in VISEMES] + ['ORIG']     # ORIG: keep the original frame here

# when a shape has no asset, the nearest one that exists is used
FALLBACK = {
    'REST': ['MBP'], 'MBP': ['REST'], 'AA': ['OO', 'EE'], 'EE': ['SZ', 'AA'], 'OO': ['WQ', 'AA'],
    'WQ': ['OO', 'REST'], 'FV': ['SZ', 'MBP', 'REST'], 'L': ['EE', 'AA', 'SZ'], 'TH': ['L', 'EE', 'SZ'],
    'SZ': ['EE', 'REST'],
}


def keyframes_from_frames(per_frame, min_hold=2):
    """Runs of equal shapes -> keyframes [{f, v}]; runs shorter than min_hold join a neighbour
    (a closure keeps its frames: MBP is short in speech but must show)."""
    if not per_frame: return []
    runs = []
    for i, v in enumerate(per_frame):
        if runs and runs[-1][1] == v: runs[-1][2] += 1
        else: runs.append([i, v, 1])
    changed = True
    while changed and len(runs) > 1:
        changed = False
        for k, (s, v, ln) in enumerate(runs):
            if ln >= min_hold or v == 'MBP': continue
            nb = k - 1 if k > 0 else k + 1
            if k + 1 < len(runs) and k > 0 and runs[k + 1][2] > runs[k - 1][2]: nb = k + 1
            runs[nb][2] += ln
            if nb == k + 1: runs[nb][0] = s
            del runs[k]; changed = True; break
        merged = []
        for r in runs:
            if merged and merged[-1][1] == r[1]: merged[-1][2] += r[2]
            else: merged.append(r)
        runs = merged
    return [{'f': s, 'v': v} for s, v, _ in runs]


def frames_from_keyframes(keys, n):
    out = ['REST'] * n; keys = sorted(keys, key=lambda k: k['f'])
    for i, k in enumerate(keys):
        end = keys[i + 1]['f'] if i + 1 < len(keys) else n
        for f in range(max(0, k['f']), min(n, end)): out[f] = k['v']
    return out


def blend_at(keys, f, transition):
    """(previous shape, current shape, weight of the current one) at frame f."""
    keys = sorted(keys, key=lambda k: k['f']); cur = prev = None
    for i, k in enumerate(keys):
        if k['f'] <= f:
            cur = k; prev = keys[i - 1] if i > 0 else None
        else:
            break
    if cur is None: return None, 'REST', 1.0
    if prev is None or transition <= 0: return None, cur['v'], 1.0
    w = min(1.0, (f - cur['f'] + 1) / (transition + 1))
    return (prev['v'], cur['v'], w) if w < 1 else (None, cur['v'], 1.0)
