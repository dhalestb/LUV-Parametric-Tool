"""B2.1 figure layer for N072 (smooth, muted figures; B2.1 replaces the faceted B2 figures): scale figures and the saved seat positions they use.
Nothing here edits the saved model. Figures are representation; the evening set is a proposal for review."""
import re, json
import numpy as np
import model as Mo
from model import GROUND, MEZZ, rgb
import mesh as M

SKIN = ['#C69C84', '#8A5D45', '#DDB49B', '#6A4A3B', '#B5876B']; HAIR = ['#2B2522', '#3A2E28', '#1E1E1E', '#5A4636', '#7E7A76']
# muted everyday clothing: oatmeal, charcoal, navy, olive, white shirt, slate, clay, denim (no saturated project colours on people)
TOPS = ['#D9D2C5', '#4A4D52', '#2F3B4C', '#6B6A55', '#ECEAE6', '#6F7A86', '#9A6F5A', '#5C6F84']; LEGS = ['#3A3C40', '#2C3138', '#55606B', '#6E6457', '#3E4A5A']

def ellipsoid(c, r, n=18, m=12, axes=None):
    """Smooth ellipsoid (no jitter) so heads and hands read as rounded, not faceted."""
    c = np.asarray(c, float); A = np.eye(3) if axes is None else np.asarray(axes, float)
    P = [c - A[1] * r[1]]
    for i in range(1, m):
        ph = np.pi * i / m
        for j in range(n):
            th = 2 * np.pi * j / n
            P.append(c + A[0] * r[0] * np.sin(ph) * np.cos(th) - A[1] * r[1] * np.cos(ph) + A[2] * r[2] * np.sin(ph) * np.sin(th))
    P.append(c + A[1] * r[1]); P = np.array(P); T = []
    for j in range(n): T.append((0, 1 + (j + 1) % n, 1 + j))
    for i in range(m - 2):
        a0, b0 = 1 + i * n, 1 + (i + 1) * n
        for j in range(n):
            k = (j + 1) % n; T += [(a0 + j, a0 + k, b0 + k), (a0 + j, b0 + k, b0 + j)]
    top = 1 + (m - 2) * n
    for j in range(n): T.append((len(P) - 1, top + j, top + (j + 1) % n))
    T = np.array(T); q = P[T]; nrm = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); out = np.einsum('ij,ij->i', nrm, q.mean(1) - c) < 0
    T[out] = T[out][:, ::-1]          # outward winding, so cut-face (poche) tests never treat a head as a section cut
    return P, T

def limb(a, b, ra, rb=None, n=16, side=None, squash=1.0):
    """Tapered prism between two points; optional elliptical section (squash) across 'side'."""
    a = np.asarray(a, float); b = np.asarray(b, float); rb = ra if rb is None else rb; ax = b - a; L = np.linalg.norm(ax)
    if L < 1e-6: return np.zeros((0, 3)), np.zeros((0, 3), int)
    ax /= L; s = np.asarray(side if side is not None else (1, 0, 0), float); s = s - ax * (s @ ax)
    if np.linalg.norm(s) < 1e-6: s = np.array([0, 0, 1.0]) - ax * ax[2]
    s /= np.linalg.norm(s); t = np.cross(ax, s); ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
    ring = lambda c, r: c + np.outer(np.cos(ang) * r, s) + np.outer(np.sin(ang) * r * squash, t)
    P = np.vstack([ring(a, ra), ring(b, rb), a[None], b[None]]); T = []
    for i in range(n):
        j = (i + 1) % n; T += [[i, j, n + j], [i, n + j, n + i], [2 * n, j, i], [2 * n + 1, n + i, n + j]]
    return P, np.array(T)

def person(x, z, floor, facing, pose='stand', H=5.7, seed=0, seat=None, arm=None, lean=0.0):
    """Smooth scale figure. facing = angle of the forward vector in the X-Z plane (radians). Returns [(P, T, colour)]."""
    f = np.array([np.cos(facing), 0, np.sin(facing)]); l = np.array([-np.sin(facing), 0, np.cos(facing)]); up = np.array([0, 1.0, 0])
    o = np.array([x, floor, z], float); k = seed
    skin, hair, top, leg = rgb(SKIN[k % 5]), rgb(HAIR[(k * 3) % 5]), rgb(TOPS[(k * 5 + 1) % 8]), rgb(LEGS[(k * 2) % 5])
    hipw, shw = .085 * H, .118 * H; th, sh_ = .245 * H, .245 * H; parts = []
    if pose == 'sit':
        hy = (seat if seat is not None else 1.7) + .30; hip = o + up * hy - f * .15
        knees = [hip + f * th + l * s * hipw for s in (1, -1)]; hips = [hip + l * s * hipw for s in (1, -1)]
        ankles = [kn - up * (kn[1] - floor - .1) + f * .08 for kn in knees]
        torso_top = hip + up * (.30 * H) + f * (.10 + lean)
    else:
        step = .0 if pose == 'stand' else .55
        hip = o + up * (.52 * H); hips = [hip + l * s * hipw for s in (1, -1)]
        ankles = [o + l * hipw * .9 + up * .1 + f * step * .5, o - l * hipw * .9 + up * .1 - f * step * .5]
        knees = [(h + a) / 2 + f * (.12 if pose != 'stand' else .03) for h, a in zip(hips, ankles)]
        torso_top = hip + up * (.30 * H) + f * lean
    for h, kn, an in zip(hips, knees, ankles):
        parts += [(*limb(h, kn, .075 * H / 1.0 * .62, .055 * H * .62 / .62 * .62, side=l), leg), (*limb(kn, an, .052 * H * .62, .038 * H * .62, side=l), leg)]
        parts.append((*ellipsoid(kn, (.052 * H * .62,) * 3, 12, 8), leg))
        parts.append((*ellipsoid(an - up * .04 + f * .2, (.17, .07, .1), 14, 8, axes=[f, up, l]), rgb('#2E2B29')))
    parts.append((*limb(hip - up * .05, torso_top, hipw * 1.25, shw * 1.05, side=l, squash=.58), top))
    neck = torso_top + up * (.035 * H); head = neck + up * (.075 * H) + f * .03
    parts.append((*limb(torso_top, neck, .05 * H * .62, .042 * H * .62, side=l), skin))
    parts.append((*ellipsoid(head, (.056 * H, .068 * H, .062 * H), axes=[f, up, l]), skin))
    long = (k % 3 == 1); parts.append((*ellipsoid(head + up * (.022 * H) - f * (.012 * H), (.06 * H, (.06 if long else .052) * H, .066 * H), axes=[f, up, l]), hair))
    parts.append((*ellipsoid(torso_top + up * .02, (shw * .95, .07 * H, shw * .62), 16, 8, axes=[l, up, f]), top))      # rounded shoulders
    # arms: default hang; 'table' rests forearms forward; 'point' raises the right arm; 'rail' holds a rail ahead
    for s in (1, -1):
        sh = torso_top + l * s * shw - up * .08; mode = arm[0 if s == 1 else 1] if isinstance(arm, (list, tuple)) else arm
        if mode == 'table': el = sh - up * .9 + f * .35; wr = el + f * .95 - up * .05 - l * s * .15
        elif mode == 'point': el = sh + f * .75 + up * .05; wr = el + f * .85 + up * .25
        elif mode == 'rail': el = sh - up * .75 + f * .45; wr = el + f * .7 + up * .1
        elif mode == 'cup': el = sh - up * .85 + f * .2; wr = el + f * .55 + up * .55 - l * s * .15
        else: el = sh - up * (.165 * H) - f * .03 + l * s * .06; wr = el - up * (.15 * H) + f * .12
        parts += [(*limb(sh, el, .036 * H * .7, .03 * H * .7), top), (*limb(el, wr, .028 * H * .7, .022 * H * .7), skin if k % 2 else top)]
        parts.append((*ellipsoid(el, (.03 * H * .7,) * 3, 12, 8), top))
        parts.append((*ellipsoid(wr + (wr - el) / max(np.linalg.norm(wr - el), 1e-6) * .07, (.075, .1, .05), 12, 8), skin))
    return parts

def saved_seats():
    """Seat positions and facing read from the saved model: chairs (moulded seat + lumbar pad) and benches (upholstered seat + bolster)."""
    P, T, tm, meta, _ = Mo.northern(); seats, backs = [], []
    for i, m in enumerate(meta):
        tri = T[tm == i]
        for name, s, c in m['elements']:
            kind = 'seat' if ('moulded seat' in name or 'upholstered seat' in name) else 'back' if ('lumbar pad' in name or 'bolster' in name) else None
            if not kind: continue
            t = tri[s // 3:(s + c) // 3]
            if not len(t): continue
            p = P[t.reshape(-1)]; ctr = p.mean(0)
            if not (Mo.RECT[0] - 4 < ctr[0] < Mo.RECT[2] + 4 and Mo.RECT[1] - 4 < ctr[2] < Mo.RECT[3] + 4): continue
            (seats if kind == 'seat' else backs).append(dict(name=re.sub(r'\s*\d+$', '', name), c=ctr, lo=p.min(0), hi=p.max(0), bench='upholstered' in name or 'bolster' in name))
    out = []
    for s in seats:
        b = min((b for b in backs if b['bench'] == s['bench']), key=lambda b: np.linalg.norm(b['c'][[0, 2]] - s['c'][[0, 2]]))
        d = s['c'][[0, 2]] - b['c'][[0, 2]]; n = np.linalg.norm(d)
        level = GROUND if s['c'][1] < 9 else MEZZ
        if s['bench']:
            # bolster centroid sits behind the seat; the bench runs across that direction
            ext = (s['hi'] - s['lo'])[[0, 2]]; along = np.array([0, 1.0]) if ext[1] > ext[0] else np.array([1.0, 0]); fwd = d - along * (d @ along)
            if np.linalg.norm(fwd) < .05: fwd = np.array([1.0, 0]) if along[1] else np.array([0, 1.0])
            fwd /= np.linalg.norm(fwd)
            for off in (-1.15, 1.15):
                q = s['c'][[0, 2]] + along * off; out.append(dict(name=s['name'], x=float(q[0]), z=float(q[1]), top=float(s['hi'][1]), facing=float(np.arctan2(fwd[1], fwd[0])), level=level, bench=True))
        else:
            fwd = d / n if n > .05 else np.array([1.0, 0])
            out.append(dict(name=s['name'], x=float(s['c'][0]), z=float(s['c'][2]), top=float(s['hi'][1]), facing=float(np.arctan2(fwd[1], fwd[0])), level=level, bench=False))
    return out

def nearest(seats, x, z, key=None):
    c = [s for s in seats if key is None or key in s['name']]
    return min(c, key=lambda s: (s['x'] - x) ** 2 + (s['z'] - z) ** 2)

def sitter(s, seed, arm='table', H=5.6):
    return dict(kind='seated', where=s['name'], x=s['x'], z=s['z'], floor=s['level'], seat=s['top'] - s['level'] - .02, facing=s['facing'], pose='sit', arm=arm, H=H, seed=seed)

def day(seats):
    """Daytime occupation on saved seats, plus four standing or moving figures."""
    S = lambda x, z, key=None: nearest(seats, x, z, key)
    cons = sorted([s for s in seats if 'Controlled consultation' in s['name']], key=lambda s: (round(s['x']), s['z']))
    crit = sorted([s for s in seats if 'Critique table' in s['name']], key=lambda s: (s['x'], s['z']))
    F = [sitter(cons[0], 1), sitter(cons[1], 2), sitter(cons[3], 3, H=5.8),
         sitter(crit[0], 4), sitter(crit[1], 5, arm=['table', 'point']),
         sitter(S(1284.8, -2014.5, 'N-03 / studio 2'), 6), sitter(S(1277.7, -2036.5, 'N-03 / studio 3'), 7),
         sitter(S(1269, -1967, 'N-02 / studio 2'), 8), sitter(S(1275, -1953, 'N-02 / studio 3'), 9),
         sitter(S(1249, -1958, 'Materials library'), 10)]
    F += [dict(kind='standing', where='at the writable edge of the critique table', x=1284.35, z=-1999.3, floor=GROUND, facing=np.pi, pose='stand', arm=['point', None], H=5.9, seed=11),
          dict(kind='standing', where='bay passage behind the consultation room', x=1279.7, z=-1987.6, floor=GROUND, facing=0.15, pose='stand', arm=['cup', None], H=5.5, seed=12),
          dict(kind='standing', where='bay passage north of the consultation room', x=1271.6, z=-1975.7, floor=GROUND, facing=0.15, pose='stand', arm=['point', None], H=5.8, seed=15),
          dict(kind='standing', where='bay passage north of the consultation room', x=1274.6, z=-1975.5, floor=GROUND, facing=3.3, pose='stand', arm=['cup', None], H=5.5, seed=16),
          dict(kind='walking', where='open stair, descending', x=1260.0, z=-1962.35, floor=GROUND + 9 * (MEZZ - GROUND) / 16, facing=np.pi / 2, pose='walk', arm=['rail', None], H=5.7, seed=13),
          dict(kind='standing', where='mezzanine overlook guard', x=1254.6, z=-1960.0, floor=MEZZ, facing=0.0, pose='stand', arm='rail', H=5.8, seed=14, lean=.12)]
    return F

def evening(seats, spots=()):
    """Proposed evening use: the saved furniture stays; people stand on free floor found by checks.spots(). For review."""
    cons = sorted([s for s in seats if 'Controlled consultation' in s['name']], key=lambda s: (round(s['x']), s['z']))
    F = [sitter(cons[0], 21, arm=None), sitter(cons[2], 22, arm=None)]
    pts = np.array(spots) if len(spots) else np.zeros((0, 2))
    for i, (x, z) in enumerate(spots):
        d = pts - np.array([x, z]); dist = np.linalg.norm(d, axis=1); dist[i] = 1e9; j = int(np.argmin(dist))
        a = np.arctan2(d[j, 1], d[j, 0]) if dist[j] < 6 else 0.0                       # turn toward the nearest neighbour, otherwise toward the bay
        F.append(dict(kind='standing', where='evening gathering', x=x, z=z, floor=GROUND, facing=float(a), pose='stand', arm=['cup', None] if i % 2 else None, H=5.4 + (i % 5) * .13, seed=30 + i))
    return F

def meshes(figs):
    out = []
    for i, f in enumerate(figs):
        for P, T, c in person(f['x'], f['z'], f['floor'], f['facing'], f['pose'], f.get('H', 5.7), f['seed'], f.get('seat'), f.get('arm'), f.get('lean', 0)):
            if len(T): out.append((P, T, c, 900000 + i))
    return out
