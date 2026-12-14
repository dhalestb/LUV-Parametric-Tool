"""Stage A drawings rendered from the model: Production 3.1 buildings + Miami context + Production 3.2 landscape."""
import numpy as np
from PIL import Image, ImageFilter
import source
from raster import raster

PALETTE = dict(offwhite='#F7F6F5', gray='#B9BEC6', aqua='#9BD5E4', light='#71BEDA', mid='#43A9CF', cyan='#1293C2', teal='#0E6F92', dark='#095775', deep='#073C52', gold='#D6AD4F')
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255

NATURAL = {  # sRGB display colours for landscape materials in model views
    'walk': '#cfc5b0', 'floor': '#cfc5b0', 'limestone': '#e2d8c2', 'tread': '#bdb39f', 'terrazzo': '#d9d0bd', 'soil': '#5a4633', 'groundcover': '#6f8f3e', 'green': '#4f7a34',
    'frond': '#3f7046', 'canopy': '#567d3c', 'teak': '#9a6238', 'timber': '#8a5a36', 'ash': '#b48a5a', 'steel': '#6a6f72', 'graphite': '#3c4043', 'court': '#a39d92', 'drive': '#4a4c50',
    'crossing': '#c4b89c', 'tactile': '#D6AD4F', 'sidewalk': '#8b8b89', 'water': '#3d6a63', 'glass': '#71BEDA', 'membrane': '#4a4d4c', 'clay': '#8a6a52', 'sand': '#d8c9a3', 'stair': '#c9c1b2',
    'road': '#3a3b3e', 'bay': '#0E6F92', 'city': '#5b5f66', 'site': '#2b2c2e', 'wallctx': '#6a6c70', 'figure': '#6b6f75'}
ARCH = '#F1EFEC'   # original and developed architecture: neutral off-white, shaded

class Scene:
    def __init__(self): self.P, self.T, self.C, self.G, self.tags, n = [], [], [], [], [], 0
    def add(self, P, T, color, tag, group=0):
        n = sum(len(p) for p in self.P)
        self.P.append(np.asarray(P, float)); self.T.append(np.asarray(T, np.int64) + n)
        c = np.asarray(color, float)
        self.C.append(np.tile(c, (len(T), 1)) if c.ndim == 1 else c)
        self.G.append(np.full(len(T), group, np.int32) if np.isscalar(group) else np.asarray(group, np.int32)); self.tags.append((tag, len(T)))
    def done(self):
        self.P = np.vstack(self.P); self.T = np.vstack(self.T); self.C = np.vstack(self.C); self.G = np.concatenate(self.G)
        a, b, c = self.P[self.T[:, 0]], self.P[self.T[:, 1]], self.P[self.T[:, 2]]
        n = np.cross(b - a, c - a); L = np.linalg.norm(n, axis=1); L[L == 0] = 1
        self.N = n / L[:, None]
        self.tag = np.concatenate([np.full(k, i, np.int16) for i, (t, k) in enumerate(self.tags)]); self.tagnames = [t for t, k in self.tags]
        return self
    def mask(self, names):
        ids = [i for i, t in enumerate(self.tagnames) if t in names]
        return np.isin(self.tag, ids)

def building_colors(meta, tm, mode='neutral'):
    mat = np.array([m['material'] or '' for m in meta]); space = np.array([m['space'] or '' for m in meta])
    land = np.array([bool(s) and (('-T' in s) or s == 'G01' or s.startswith('path-')) for s in space])
    cols = np.zeros((len(meta), 3))
    for i, (mk, isl) in enumerate(zip(mat, land)):
        if mk == 'glass': cols[i] = rgb(PALETTE['light'])
        elif isl or mk in ('frond', 'groundcover', 'canopy', 'soil', 'green'): cols[i] = rgb(NATURAL.get(mk, '#cfc5b0'))
        elif mk in ('teak', 'timber', 'ash') and mode != 'neutral': cols[i] = rgb(NATURAL[mk])
        else: cols[i] = rgb(ARCH) * (0.93 if mk not in ('retained', 'wall') else 1.0)
    return cols[tm], land[tm]

def load_scene(stage='3.2', buildings=('Southern', 'Northern'), context=True, landscape=True, vw_only=False):
    """stage '3.2' adds the new landscape; '3.1' shows the earlier model as preserved."""
    s = Scene(); gid = 1
    for name in buildings:
        P, T, tm, meta, mats = source.building(name)
        col, land = building_colors(meta, tm)
        if vw_only:
            sp = np.array([(m['space'] or '') for m in meta]); keep = np.array([('-T' in x) or x == 'vertical-walls' for x in sp])[tm]
            T, col, tm = T[keep], col[keep], tm[keep]
        s.add(P, T, col, name, group=gid + tm); gid += len(meta) + 1
    if context:
        P, T, tm, meta, mats = source.context()
        kind = np.array([m['trail'][1] for m in meta])
        cmap = {'Roadways': 'road', 'Water': 'bay', 'Site': 'site', 'Adjacent Buildings': 'city', 'Retaining Wall': 'wallctx'}
        col = np.array([rgb(NATURAL[cmap[k]]) for k in kind])[tm]
        s.add(P, T, col, 'context', group=gid + np.array([list(cmap).index(k) for k in kind])[tm]); gid += 8
    if stage == '3.2' and landscape:
        P, T, tm, meta, mats = source.load_glb(source.OUT / 'Landscape.glb')
        col = np.array([rgb(NATURAL.get(m['material'], '#cfc5b0')) for m in meta])[tm]
        s.add(P, T, col, 'stageA', group=gid + tm); gid += len(meta) + 1
    elif stage == '3.1' and context:
        P, T, tm, meta, mats = source.load_glb(source.V31 / 'Miami-site.glb', only=lambda tr: tr[0] == 'Campus', skip=lambda tr, n: len(tr) == 2 and not tr[1].startswith('Exchange court'))
        col = np.array([rgb(NATURAL.get(m['material'], '#cfc5b0')) for m in meta])[tm]
        s.add(P, T, col, 'court31', group=gid + tm)
    return s

def figure(x, z, y, h=5.75, seed=0):
    """Scale figure for views and sections (render only, never exported)."""
    import mesh as M
    body = M.cylinder(x, z, y, y + h * .84, .34, .62, 8); head = M.blob(x, y + h * .93, z, .34, .40, .34, seed=seed, n=6, m=4)
    return M.merge([body, head])

def add_figures(scene, places):
    import mesh as M
    ms = [figure(x, z, y, seed=i) for i, (x, y, z) in enumerate(places)]
    P, T = M.merge(ms); scene.add(P, T, rgb(NATURAL['figure']), 'figures', group=999999)

# ---------------------------------------------------------------- cameras
class Camera:
    def __init__(self, eye, target, W, H, ortho_height=None, fov=55.0, up=(0, 1, 0)):
        self.eye = np.array(eye, float); self.W, self.H = W, H
        f = np.array(target, float) - self.eye; f /= np.linalg.norm(f)
        r = np.cross(f, np.array(up, float)); r /= np.linalg.norm(r); u = np.cross(r, f)
        self.f, self.r, self.u = f, r, u; self.ortho = ortho_height; self.fov = fov
        self.scale = (H / ortho_height) if ortho_height else (H / 2) / np.tan(np.radians(fov) / 2)
    def cam(self, P):
        q = P - self.eye
        return np.c_[q @ self.r, q @ self.u, q @ self.f]
    def screen(self, Vc):
        if self.ortho: return np.c_[self.W / 2 + Vc[:, 0] * self.scale, self.H / 2 - Vc[:, 1] * self.scale]
        return np.c_[self.W / 2 + Vc[:, 0] / Vc[:, 2] * self.scale, self.H / 2 - Vc[:, 1] / Vc[:, 2] * self.scale]
    def project(self, P):
        return self.screen(self.cam(np.atleast_2d(np.asarray(P, float))))
    def world(self, px, py, depth):
        if self.ortho:
            a = (px + .5 - self.W / 2) / self.scale; b = -(py + .5 - self.H / 2) / self.scale
            return self.eye + a[..., None] * self.r + b[..., None] * self.u + depth[..., None] * self.f
        a = (px + .5 - self.W / 2) / self.scale * depth; b = -(py + .5 - self.H / 2) / self.scale * depth
        return self.eye + a[..., None] * self.r + b[..., None] * self.u + depth[..., None] * self.f

def clip_near(Vc, T, near):
    """Clip triangles against z = near in camera space. Returns vertices, triangles and source triangle index."""
    z = Vc[:, 2]; inside = z[T] >= near; cnt = inside.sum(1)
    keep = np.nonzero(cnt == 3)[0]
    outV, outT, outI = [Vc], [T[keep]], [keep]; n = len(Vc)
    for case in (1, 2):
        idx = np.nonzero(cnt == case)[0]
        if not len(idx): continue
        t = T[idx]; ins = inside[idx]
        # rotate so that the lone vertex (inside for case 1, outside for case 2) comes first
        lone = np.argmax(ins if case == 1 else ~ins, axis=1)
        t = np.stack([t[np.arange(len(t)), (lone + k) % 3] for k in range(3)], 1)
        a, b, c = Vc[t[:, 0]], Vc[t[:, 1]], Vc[t[:, 2]]
        tb = ((near - a[:, 2]) / (b[:, 2] - a[:, 2]))[:, None]; tc = ((near - a[:, 2]) / (c[:, 2] - a[:, 2]))[:, None]
        ab = a + (b - a) * tb; ac = a + (c - a) * tc
        m = len(t)
        if case == 1:
            outV += [a, ab, ac]; outT.append(np.c_[n + np.arange(m), n + m + np.arange(m), n + 2 * m + np.arange(m)]); outI.append(idx); n += 3 * m
        else:
            outV += [ab, b, c, ac]
            i0 = n + np.arange(m); outT += [np.c_[i0, i0 + m, i0 + 2 * m], np.c_[i0, i0 + 2 * m, i0 + 3 * m]]; outI += [idx, idx]; n += 4 * m
    return np.vstack(outV), np.vstack(outT), np.concatenate(outI)

def shadow_map(scene, sun, focus, size=3000, extent=560.0):
    l = np.array(sun, float); l /= np.linalg.norm(l)
    cam = Camera(np.array(focus, float) + l * 900, focus, size, size, ortho_height=extent)
    Vc = cam.cam(scene.P); xy = cam.screen(Vc)
    zb = np.full((size, size), 1e18); ib = np.full((size, size), -1, np.int64)
    raster(xy, Vc[:, 2].copy(), np.ascontiguousarray(scene.T), size, size, zb, ib, True, -1e18)
    return cam, zb

def render(scene, cam, sun=(-0.45, 0.82, -0.36), ambient=0.46, shadows=None, edges=True, bg=(0, 0, 0), dmin=None, poche=None, sky=None, edge_strength=.55, fog=None, ss=1, rows=160, dim=1.0, daylight=False):
    """Shade in row bands so large sheets stay within a few hundred MB."""
    W, H = cam.W, cam.H
    Vc = cam.cam(scene.P)
    if cam.ortho: V2, T2, I2 = Vc, scene.T, None
    else: V2, T2, I2 = clip_near(Vc, scene.T, 0.6)
    xy = np.ascontiguousarray(cam.screen(V2)); dep = np.ascontiguousarray(V2[:, 2]); dm = -1e18 if dmin is None else float(dmin)
    zb = np.full((H, W), 1e18); ib = np.full((H, W), -1, np.int64)
    cutmask = None
    if poche is not None and cam.ortho:
        # cut solids: the nearest back face beyond the cut plane is not preceded by a front face
        front = scene.N @ cam.f < 0
        Tf = np.ascontiguousarray(T2[front]); Tb = np.ascontiguousarray(T2[~front]); idf = np.nonzero(front)[0]
        raster(xy, dep, Tf, W, H, zb, ib, True, dm)
        zk = np.full((H, W), 1e18); ik = np.full((H, W), -1, np.int64)
        raster(xy, dep, Tb, W, H, zk, ik, True, dm)
        cutmask = (zk < 1e17) & (zk <= zb + 0.04)
        ib = np.where(ib >= 0, idf[np.clip(ib, 0, None)], -1)
        del zk, ik
    else:
        if daylight and not cam.ortho:
            from raster import node_raster
            node_raster(xy,dep,T2,W,H,zb,ib,True,dm,True)
        else:
            raster(xy, dep, np.ascontiguousarray(T2), W, H, zb, ib, True, dm)
    del Vc, V2, xy
    hit = (ib >= 0) | (cutmask if cutmask is not None else False)
    tri = np.where(hit, ib if I2 is None else I2[np.clip(ib, 0, None)], 0).astype(np.int32); del ib
    l = np.array(sun, float); l /= np.linalg.norm(l)
    out = np.zeros((H, W, 3), np.uint8); ncode = np.zeros((H, W, 3), np.int8); backm = np.zeros((H, W), bool)
    xs = np.arange(W)
    for r0 in range(0, H, rows):
        r1 = min(H, r0 + rows); sl = slice(r0, r1)
        t = tri[sl]; h = hit[sl]; z = np.where(h, zb[sl], 1.0)
        N = scene.N[t]; C = scene.C[t]
        yy, xx = np.meshgrid(np.arange(r0, r1), xs, indexing='ij')
        Pw = cam.world(xx, yy, z)
        view = (Pw - cam.eye) if not cam.ortho else np.broadcast_to(cam.f, Pw.shape)
        back = np.einsum('ijk,ijk->ij', N, view) > 0
        Nf = np.where(back[..., None], -N, N)
        diff = np.clip(Nf @ l, 0, 1)
        lit = 1.0
        if shadows is not None:
            scam, szb = shadows
            q = (Pw + Nf * 0.12).reshape(-1, 3)
            sc = scam.cam(q); sxy = scam.screen(sc)
            acc = np.zeros(len(sc))
            for ox, oy in ((-.6, -.6), (.6, -.6), (-.6, .6), (.6, .6), (0, 0)):
                sx = np.clip((sxy[:, 0] + ox).astype(int), 0, scam.W - 1); sy = np.clip((sxy[:, 1] + oy).astype(int), 0, scam.H - 1)
                acc += szb[sy, sx] >= sc[:, 2] - 0.35
            lit = (acc / 5).reshape(h.shape)
        shade = ambient * (0.72 + 0.28 * (0.5 + 0.5 * Nf[..., 1])) + (1 - ambient) * diff * lit
        if daylight:
            # Hemisphere fill and a weaker bounced key on faces opposite the sun.
            shade = ambient*(.91+.09*Nf[...,1]) + (1-ambient)*diff*(.23+.77*lit) + .07*np.maximum(0,-Nf@l)
        img = C * shade[..., None]
        if poche is not None:
            cm = cutmask[sl] if cutmask is not None else (back & h)
            img = np.where(cm[..., None], np.array(poche, float), img * dim)
        if fog is not None and not cam.ortho:
            f = np.clip((z - fog[0]) / (fog[1] - fog[0]), 0, 1)[..., None] * fog[2]
            img = img * (1 - f) + np.array(fog[3]) * f
        if sky is not None:
            tt = (np.arange(r0, r1) / H)[:, None, None]; skyimg = np.array(sky[0]) * (1 - tt) + np.array(sky[1]) * tt
            img = np.where(h[..., None], img, np.broadcast_to(skyimg, img.shape))
        else:
            img = np.where(h[..., None], img, np.array(bg, float))
        out[sl] = (np.clip(img, 0, 1) * 255).astype(np.uint8); ncode[sl] = (Nf * 100).astype(np.int8); backm[sl] = back & h
    if edges:
        d = np.where(hit, zb, 1e6).astype(np.float32); g = scene.G[tri] * hit
        e = np.zeros((H, W), bool)
        for ax in (0, 1):
            dd = np.abs(np.diff(d, axis=ax))
            if cam.ortho: big = dd > 0.9
            else:
                lo = np.minimum(d[1:, :], d[:-1, :]) if ax == 0 else np.minimum(d[:, 1:], d[:, :-1]); big = dd / lo > 0.02
            nd = (np.diff(ncode.astype(np.int16), axis=ax) ** 2).sum(-1) > 3500
            gd = np.diff(g, axis=ax) != 0
            ee = big | (nd & (dd > 0.02 if cam.ortho else nd)) | (nd & gd)
            if ax == 0: e[1:, :] |= ee
            else: e[:, 1:] |= ee
        out[e] = (out[e] * (1 - edge_strength)).astype(np.uint8)
    im = Image.fromarray(out)
    if ss > 1: im = im.resize((W // ss, H // ss), Image.LANCZOS)
    return im, dict(zb=zb, hit=hit, tri=tri, back=backm)
