"""B2 / N072 pilot: one scene for plan, section and view.
Saved construction = Production 3.1 Northern.glb (unchanged) + B1 landscape + Miami context. Pilot proposals are separate meshes."""
import sys, json
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import source, render as R, mesh as M
from render import rgb, Scene, Camera

V31 = source.V31; OUT = source.OUT / 'b2'; B1 = source.OUT / 'b1'
STUDY = json.loads((V31 / 'N072.json').read_bytes())['study']
RECT = STUDY['rect']                       # X0, Z0, X1, Z1 of the saved study window
GROUND, MEZZ = 1.403, 10.653
INTERIOR = {  # light interior materials for model views (not the diagram palette)
    'retained': '#EDEAE4', 'wall': '#E9E6E0', 'partition': '#E4E1DB', 'roof': '#DEDBD5', 'floor': '#CFC8BB', 'terrazzo': '#D8D2C6', 'ash': '#C9A274', 'teak': '#A8703F', 'timber': '#B98A58',
    'steel': '#7C8286', 'graphite': '#4A4E52', 'brass': '#C9A14A', 'glass': '#9BD5E4', 'ice': '#DCEBEE', 'light': '#FFFFFF', 'guard': '#8E9498', 'acoustic': '#B9B4AA', 'fabric': '#8C9AA6',
    'indigo': '#3F5C7E', 'coral': '#C9775C', 'limestone': '#DCD4C2', 'jade': '#7FA58F', 'resin': '#E8E6E0', 'screen': '#2E3236', 'walk': '#CFC5B0'}

def clip_plane(P, T, n, d, keep_below=True):
    """Clip triangles to the half space n.p <= d (or >= d). Returns P, T, source triangle index."""
    s = (d - P @ np.asarray(n, float)) * (1 if keep_below else -1)
    Vc = np.c_[P, s]; Q, T2, I = R.clip_near(np.c_[np.zeros((len(P), 2)), s], T, 0.0)
    # clip_near interpolates only its own columns; redo the interpolation on full positions
    return _clip_full(P, T, s)

def _clip_full(P, T, s):
    inside = s[T] >= 0; cnt = inside.sum(1); keep = np.nonzero(cnt == 3)[0]
    outP, outT, outI = [P], [T[keep]], [keep]; n = len(P)
    for case in (1, 2):
        idx = np.nonzero(cnt == case)[0]
        if not len(idx): continue
        t = T[idx]; ins = inside[idx]; lone = np.argmax(ins if case == 1 else ~ins, axis=1)
        t = np.stack([t[np.arange(len(t)), (lone + k) % 3] for k in range(3)], 1)
        a, b, c = P[t[:, 0]], P[t[:, 1]], P[t[:, 2]]; sa, sb, sc = s[t[:, 0]], s[t[:, 1]], s[t[:, 2]]
        ab = a + (b - a) * (sa / (sa - sb))[:, None]; ac = a + (c - a) * (sa / (sa - sc))[:, None]; m = len(t)
        if case == 1:
            outP += [a, ab, ac]; outT.append(np.c_[n + np.arange(m), n + m + np.arange(m), n + 2 * m + np.arange(m)]); outI.append(idx); n += 3 * m
        else:
            outP += [ab, b, c, ac]; i0 = n + np.arange(m); outT += [np.c_[i0, i0 + m, i0 + 2 * m], np.c_[i0, i0 + 2 * m, i0 + 3 * m]]; outI += [idx, idx]; n += 4 * m
    return np.vstack(outP), np.vstack(outT), np.concatenate(outI)

_cache = {}
def northern():
    if 'n' not in _cache: _cache['n'] = source.load_glb(V31 / 'Northern.glb')
    return _cache['n']

def window(P, T, x0, x1, z0, z1):
    c = P[T].mean(1); return (c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 2] > z0) & (c[:, 2] < z1)

def cut(P, T, tm, meta, origin, normal, right, up):
    """Intersect triangles with a plane. Returns {material: segments[n,2,2]} in (right, up) coordinates and the group index per segment."""
    origin = np.asarray(origin, float); normal = np.asarray(normal, float); right = np.asarray(right, float); up = np.asarray(up, float)
    h = (P - origin) @ normal; m = h[T]; sel = (m.min(1) < 0) & (m.max(1) >= 0); t = T[sel]; m = m[sel]
    u = (m < 0) != (np.roll(m, -1, axis=1) < 0)
    i = t[u]; j = np.roll(t, -1, axis=1)[u]
    pts = P[i] + (P[j] - P[i]) * (h[i] / (h[i] - h[j]))[:, None] - origin
    lines = np.c_[pts @ right, pts @ up].reshape(-1, 2, 2); keep = np.linalg.norm(lines[:, 1] - lines[:, 0], axis=1) > .01
    return lines[keep], tm[sel][keep]
