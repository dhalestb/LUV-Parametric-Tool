"""Mesh primitives for the Stage A landscape. World feet, Y up, plan polygons in (X, Z)."""
import numpy as np
import mapbox_earcut as earcut
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient

def _rings(p):
    p = orient(p, 1.0)
    rings = [np.array(p.exterior.coords)[:-1]] + [np.array(h.coords)[:-1] for h in p.interiors]
    return [r for r in rings if len(r) >= 3]

def tri2d(p):
    rings = _rings(p)
    v = np.vstack(rings)
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    t = earcut.triangulate_float64(v, ends).reshape(-1, 3)
    return v, t, rings

def polys(g, simplify=0.02, amin=0.05):
    out = []
    for p in getattr(g, 'geoms', [g]):
        if p.geom_type != 'Polygon' or p.is_empty: continue
        p = p.simplify(simplify) if simplify else p
        if p.is_valid and p.area > amin: out.append(p)
    return out

def prism(g, y0, top, simplify=0.02):
    """Closed solid under a polygon. `top` is a level or a function f(x, z)."""
    f = top if callable(top) else (lambda x, z: np.full(len(np.atleast_1d(x)), float(top)))
    P, T = [], []
    n = 0
    for p in polys(g, simplify):
        v, t, rings = tri2d(p)
        if not len(t): continue
        yt = f(v[:, 0], v[:, 1])
        up = np.c_[v[:, 0], yt, v[:, 1]]; dn = np.c_[v[:, 0], np.full(len(v), y0), v[:, 1]]
        a, b, c = up[t[:, 0]], up[t[:, 1]], up[t[:, 2]]
        flip = np.cross(b - a, c - a)[:, 1] < 0
        tt = t.copy(); tt[flip] = tt[flip][:, ::-1]
        P += [up, dn]; T += [tt + n, tt[:, ::-1] + n + len(v)]
        off = 0
        for r in rings:
            m = len(r); i = np.arange(m); j = (i + 1) % m
            # exterior ring is CCW in (x, z); outward side faces need (i, j) order checked by normal
            q = np.c_[i + off, j + off, j + off + len(v), i + off + len(v)] + n
            a, b, d = up[i + off], up[j + off], dn[i + off]
            nrm = np.cross(b - a, d - a)
            edge = r[j] - r[i]; outward = np.c_[edge[:, 1], -edge[:, 0]]       # right of travel in (x, z) for CCW exterior
            good = (nrm[:, 0] * outward[:, 0] + nrm[:, 2] * outward[:, 1]) >= 0
            t1 = np.where(good[:, None], np.c_[q[:, 0], q[:, 1], q[:, 3]], np.c_[q[:, 0], q[:, 3], q[:, 1]])
            t2 = np.where(good[:, None], np.c_[q[:, 1], q[:, 2], q[:, 3]], np.c_[q[:, 1], q[:, 3], q[:, 2]])
            T += [t1, t2]; off += m
        n += 2 * len(v)
    if not P: return np.zeros((0, 3)), np.zeros((0, 3), np.int64)
    return np.vstack(P), np.vstack(T).astype(np.int64)

def ribbon(left, right, y, y0):
    """Solid under a strip defined by matched left/right plan polylines with a height at each station."""
    n = len(left)
    top = np.vstack([np.c_[left[:, 0], y, left[:, 1]], np.c_[right[:, 0], y, right[:, 1]]])
    bot = top.copy(); bot[:, 1] = y0
    P = np.vstack([top, bot]); T = []
    L = lambda i: i; R = lambda i: n + i
    for i in range(n - 1):
        quads = [(L(i), R(i), R(i + 1), L(i + 1)), (L(i) + 2 * n, L(i + 1) + 2 * n, R(i + 1) + 2 * n, R(i) + 2 * n),
                 (L(i), L(i + 1), L(i + 1) + 2 * n, L(i) + 2 * n), (R(i), R(i) + 2 * n, R(i + 1) + 2 * n, R(i + 1))]
        for a, b, c, d in quads: T += [(a, b, c), (a, c, d)]
    for a, b, c, d in [(L(0), L(0) + 2 * n, R(0) + 2 * n, R(0)), (L(n - 1), R(n - 1), R(n - 1) + 2 * n, L(n - 1) + 2 * n)]: T += [(a, b, c), (a, c, d)]
    T = np.array(T, np.int64)
    # orient the top faces upward, then keep the solid consistent by flipping everything if needed
    a, b, c = P[T[0, 0]], P[T[0, 1]], P[T[0, 2]]
    if np.cross(b - a, c - a)[1] < 0: T = T[:, ::-1]
    return P, T

def cylinder(x, z, y0, y1, r0, r1=None, n=10):
    r1 = r0 if r1 is None else r1
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    b = np.c_[x + r0 * np.cos(a), np.full(n, y0), z + r0 * np.sin(a)]; t = np.c_[x + r1 * np.cos(a), np.full(n, y1), z + r1 * np.sin(a)]
    P = np.vstack([b, t, [[x, y0, z]], [[x, y1, z]]]); T = []
    for i in range(n):
        j = (i + 1) % n
        T += [(i, n + i, n + j), (i, n + j, j), (2 * n, i, j), (2 * n + 1, n + j, n + i)]
    return P, np.array(T, np.int64)

def blob(x, y, z, rx, ry, rz, seed=0, n=8, m=5):
    """Low-polygon canopy or shrub."""
    rng = np.random.default_rng(seed)
    P = [[x, y - ry, z]]
    for i in range(1, m):
        ph = np.pi * i / m
        for j in range(n):
            th = 2 * np.pi * (j + .5 * (i % 2)) / n; k = 1 + rng.uniform(-.14, .14)
            P.append([x + rx * k * np.sin(ph) * np.cos(th), y - ry * np.cos(ph), z + rz * k * np.sin(ph) * np.sin(th)])
    P.append([x, y + ry, z]); P = np.array(P); T = []
    for j in range(n): T.append((0, 1 + (j + 1) % n, 1 + j))
    for i in range(m - 2):
        a0, b0 = 1 + i * n, 1 + (i + 1) * n
        for j in range(n):
            k = (j + 1) % n
            T += [(a0 + j, a0 + k, b0 + k), (a0 + j, b0 + k, b0 + j)]
    last = 1 + (m - 2) * n
    for j in range(n): T.append((last + j, last + (j + 1) % n, len(P) - 1))
    return P, np.array(T, np.int64)[:, ::-1]

def palm(x, y, z, h=14.0, seed=0):
    """Trunk and folded fronds. Returns (trunk mesh, frond mesh). Fronds are double sided."""
    rng = np.random.default_rng(seed)
    lean = rng.uniform(-.6, .6, 2)
    tp, tt = cylinder(x, z, y, y + h, .55, .32, 7)
    tp[7:14, 0] += lean[0]; tp[7:14, 2] += lean[1]; tp[-1, 0] += lean[0]; tp[-1, 2] += lean[1]
    cx, cz, cy = x + lean[0], z + lean[1], y + h
    P, T = [], []
    nf = 9
    for i in range(nf):
        th = 2 * np.pi * i / nf + rng.uniform(-.2, .2); L = rng.uniform(5.5, 7.5); w = 1.5
        d = np.array([np.cos(th), np.sin(th)]); nrm = np.array([-d[1], d[0]])
        sp = []
        for t in np.linspace(0, 1, 5):
            r = L * t; yy = cy + 1.6 * np.sin(np.pi * min(t * 1.15, 1)) - 2.6 * t * t; ww = w * (1 - .75 * t) * (0.5 + min(t * 4, 1) * .5)
            c = np.array([cx + d[0] * r, cz + d[1] * r])
            sp.append(([c[0] + nrm[0] * ww, yy - .25, c[1] + nrm[1] * ww], [c[0], yy, c[1]], [c[0] - nrm[0] * ww, yy - .25, c[1] - nrm[1] * ww]))
        base = sum(len(p) for p in P)
        P.append(np.array([q for row in sp for q in row]))
        for k in range(4):
            a = base + k * 3
            for u in (0, 1):
                quad = (a + u, a + u + 1, a + 3 + u + 1, a + 3 + u)
                T += [(quad[0], quad[1], quad[2]), (quad[0], quad[2], quad[3]), (quad[2], quad[1], quad[0]), (quad[3], quad[2], quad[0])]
    return (tp, tt), (np.vstack(P), np.array(T, np.int64))

def box_along(a, b, width, y0, y1):
    a, b = np.array(a, float), np.array(b, float); d = b - a; d /= np.linalg.norm(d); n = np.array([-d[1], d[0]]) * width / 2
    return prism(Polygon([a + n, b + n, b - n, a - n]), y0, y1, simplify=0)

def merge(meshes):
    P, T, n = [], [], 0
    for p, t in meshes:
        if len(t) == 0: continue
        P.append(p); T.append(t + n); n += len(p)
    if not P: return np.zeros((0, 3)), np.zeros((0, 3), np.int64)
    return np.vstack(P), np.vstack(T)

def volume(P, T):
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6)
