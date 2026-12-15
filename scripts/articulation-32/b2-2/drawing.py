import math
from studio import context as shoreline
import sys, json
import numpy as np
from PIL import Image, ImageFilter
import model as Mo, pilot, checks as C
from model import *

ILL = OUT / 'illustrations'; ILL.mkdir(parents=True, exist_ok=True); PPF = 37.5      # pixels per foot: 300 ppi at 1/8 in = 1 ft
PLAN = dict(x0=1240.0, x1=1310.0, z0=-2048.0, z1=-1940.0, cut=GROUND + 4.0)
SEC = dict(zA=-1953.0, zB=-1983.5, xs=1265.0, x0=1222.0, x1=1385.0, y0=-4.0, y1=40.0)
STAIR = dict(x=1257.0, z0=-1980.0, z1=-1945.0, y0=-1.0, y1=23.0)
MEZZP = dict(x0=1228.0, x1=1292.0, z0=-2046.0, z1=-1938.0, cut=MEZZ + 4.0)
CONTEXT = {'Site': '#8a857b', 'Water': '#3f7f9a', 'Retaining Wall': '#77736b', 'Adjacent Buildings': '#a2a5ab', 'Roadways': '#5a5c60'}

def record(key, data):
    f = OUT / 'Drawings.json'; d = json.loads(f.read_text()) if f.exists() else {}; d[key] = data; f.write_text(json.dumps(d, indent=1))

def saved(clip=None, region=(1195, 1345, -2085, -1905), glass=False):
    """Saved model triangles in a window, optionally clipped by fn(P, T, src) -> (P, T, src)."""
    P, T, tm, meta, _ = Mo.northern(); sel = window(P, T, *region); T1 = T[sel]; src = tm[sel]
    mats = np.array([m['material'] for m in meta])
    if not glass: k = mats[src] != 'glass'; T1 = T1[k]; src = src[k]
    if clip: P, T1, src = clip(P, T1, src)
    return P, T1, np.array([rgb(INTERIOR.get(m, '#EDEAE4')) for m in mats])[src], src

def by_plane(n, d, below=True):
    def f(P, T, src):
        s = (d - P @ np.asarray(n, float)) * (1 if below else -1); Q, T2, I = Mo._clip_full(P, T, s); return Q, T2, src[I]
    return f

def chain(*fs):
    def f(P, T, src):
        for g in fs: P, T, src = g(P, T, src)
        return P, T, src
    return f

def context(sc,region=None):
    p,t,k,m,_=shoreline()
    for i,meta in enumerate(m):
        nm=meta['trail'][1]
        sc.add(p,t[k==i],rgb(CONTEXT[nm]),nm,group=800000+i)

def figures(sc, figs, keep=None):
    for P, T, c, g in pilot.meshes(figs):
        if keep is not None and not keep(P): continue
        sc.add(P, T, c, 'figure', group=g)

def people(which='day'):
    seats = pilot.saved_seats()
    if which == 'day': return pilot.day(seats)
    floor, ob, free, clear = C.grids(); return pilot.evening(seats, C.spots(free, clear))

def ao(im, zb, hit, strength=.55, radius=9):
    """Soft contact shading from the depth buffer (screen-space occlusion estimate)."""
    z = np.where(hit, zb, np.nan); zf = np.nan_to_num(z, nan=np.nanmax(z) if np.isfinite(z).any() else 0.0).astype(np.float32)
    from scipy import ndimage
    blur = ndimage.gaussian_filter(zf, radius)
    dz = zf - blur; occ = np.clip(dz / np.maximum(zf * .035, .08), 0, 1) * hit * (dz < zf * .06)   # recessed, but not across silhouettes
    a = np.asarray(im, np.float32) * (1 - strength * occ[..., None]); return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def plan(which='day'):
    q = PLAN; W = math.ceil((q['z1'] - q['z0']) * PPF); H = int((q['x1'] - q['x0']) * PPF); small = which != 'day'
    if small: q = dict(q, x0=1262.0, x1=1308.0, z0=-2046.0, z1=-1974.0); W = int((q['z1'] - q['z0']) * 25); H = int((q['x1'] - q['x0']) * 25)
    sc = Scene(); P, T, col, src = saved(by_plane([0, 1, 0], q['cut'])); sc.add(P, T, col, 'saved', group=src)
    context(sc)
    figs = [f for f in people(which) if f['floor'] < GROUND + .5]; figures(sc, figs); sc.done()      # only people on the cut floor (none above the plan cut)
    cx, cz = (q['x0'] + q['x1']) / 2, (q['z0'] + q['z1']) / 2
    cam = Camera((cx, 400, cz), (cx, 0, cz), W, H, ortho_height=q['x1'] - q['x0'], up=(-1, 0, 0))
    occ = Scene(); occ.add(P, T, col, 'saved', group=src); figures(occ, figs); occ.done()      # shadows from the cut building and figures only
    sun = (-.42, .84, .36); sh = R.shadow_map(occ, sun, (cx, 3, cz), size=3400, extent=150)
    im, info = R.render(sc, cam, sun=sun, ambient=.62, shadows=sh, bg=(0, 0, 0), edge_strength=.5)
    im = ao(im.convert('RGB'), info['zb'], info['hit'], .35, 7)
    # dim everything outside the occupied plate so the room reads on a black sheet
    floor, ob, free, clear = C.grids(); m = Image.fromarray(((floor | ob)[:, ::-1] * 255).astype(np.uint8))     # rows = x, columns = z reversed (Z to the left)
    box = ((C.Z1 - q['z1']) / C.CELL, (q['x0'] - C.X0) / C.CELL, (C.Z1 - q['z0']) / C.CELL, (q['x1'] - C.X0) / C.CELL)
    m = m.crop(tuple(int(round(v)) for v in box)).resize((W, H), Image.BILINEAR).filter(ImageFilter.MaxFilter(int(1.2 * W / (q['z1'] - q['z0'])) | 1)).filter(ImageFilter.GaussianBlur(6))
    a = np.asarray(im, np.float32); k = (np.asarray(m, np.float32) / 255)[..., None]; im = Image.fromarray((a * (.06 + .94 * k)).astype(np.uint8))
    name = 'N072-plan-ground' if which == 'day' else 'N072-plan-evening'; im.save(ILL / (name + '.png'), dpi=(300, 300) if not small else (400, 400))
    record(name, dict(window=[q['x0'], q['x1'], q['z0'], q['z1']], cutFt=q['cut'], px=[W, H], pxPerFt=W / (q['z1'] - q['z0']), figures=len(figs), convention='Z to the left, X down (bay below), as B1'))
    print(name, W, H)

def mezz():
    q = MEZZP; ppf = PPF / 2; W = int((q['z1'] - q['z0']) * ppf); H = int((q['x1'] - q['x0']) * ppf)
    sc = Scene(); P, T, col, src = saved(by_plane([0, 1, 0], q['cut'])); sc.add(P, T, col, 'saved', group=src)      # the stair is seen through the opening
    figures(sc, [f for f in people('day') if f['floor'] >= MEZZ - .5]); sc.done()
    cx, cz = (q['x0'] + q['x1']) / 2, (q['z0'] + q['z1']) / 2
    cam = Camera((cx, 400, cz), (cx, 0, cz), W, H, ortho_height=q['x1'] - q['x0'], up=(-1, 0, 0))
    sun = (-.42, .84, .36); sh = R.shadow_map(sc, sun, (cx, 12, cz), size=2600, extent=150)
    im, info = R.render(sc, cam, sun=sun, ambient=.62, shadows=sh, bg=(0, 0, 0), edge_strength=.5)
    # surfaces below the mezzanine (the ground floor seen through the stair opening and beyond the edge) are toned down by depth, plan convention
    y = 400.0 - info['zb']; k = np.clip((MEZZ - .3 - y) / 6.0, 0, 1) * info['hit']; f = 1 - .55 * k
    im = Image.fromarray((np.asarray(im.convert('RGB'), np.float32) * f[..., None]).astype(np.uint8))
    im.save(ILL / 'N072-plan-mezzanine.png', dpi=(300, 300))
    record('N072-plan-mezzanine', dict(window=[q['x0'], q['x1'], q['z0'], q['z1']], cutFt=q['cut'], px=[W, H], pxPerFt=ppf, convention='Z to the left, X down'))
    print('mezz', W, H)

def section():
    q = SEC; W = int((q['x1'] - q['x0']) * PPF); H = int((q['y1'] - q['y0']) * PPF)
    def stepped(P, T, src):
        a = chain(by_plane([1, 0, 0], q['xs']), by_plane([0, 0, 1], q['zA']))(P, T, src)
        b = chain(by_plane([1, 0, 0], q['xs'], below=False), by_plane([0, 0, 1], q['zB']))(P, T, src)
        return np.vstack([a[0], b[0]]), np.vstack([a[1], b[1] + len(a[0])]), np.concatenate([a[2], b[2]])
    sc = Scene(); P, T, col, src = saved(stepped, region=(1200, 1345, -2085, -1930)); sc.add(P, T, col, 'saved', group=src)
    # context and landscape cut by the same stepped surface
    Pc, Tc, kc, mc, _ = shoreline(); names = np.array([m['trail'][1] for m in mc]); selc = np.ones(len(Tc),bool)
    Pq, Tq, sq = stepped(Pc, Tc[selc], kc[selc]); cols = np.array([rgb(CONTEXT.get(n, '#777777')) for n in names])[sq]; sc.add(Pq, Tq, cols, 'context', group=800000 + sq)
    figs = [f for f in people('day') if (f['z'] < q['zA'] - .8 if f['x'] < q['xs'] else f['z'] < q['zB'] - .8)]; figures(sc, figs); sc.done()
    cam = Camera(((q['x0'] + q['x1']) / 2, (q['y0'] + q['y1']) / 2, -1900), ((q['x0'] + q['x1']) / 2, (q['y0'] + q['y1']) / 2, -2000), W, H, ortho_height=q['y1'] - q['y0'])
    sun = (-.30, .80, .52); sh = R.shadow_map(sc, sun, (1290, 8, -1990), size=3400, extent=230)
    poche = (247 / 255, 246 / 255, 245 / 255)
    im, info = R.render(sc, cam, sun=sun, ambient=.66, shadows=sh, bg=(0, 0, 0), poche=poche, edge_strength=.5, dim=.86)
    im = im.convert('RGB'); a = np.asarray(im).copy()
    # ground and seawall in section: darker fill below the site datum
    cutpx = np.all(a == np.array([247, 246, 245]), axis=2); rows = np.arange(H)[:, None]; ygrade = int((q['y1'] - .66) * PPF)
    a[cutpx & (rows > ygrade)] = (58, 60, 62); im = Image.fromarray(a)
    im.save(ILL / 'N072-section-A.png', dpi=(300, 300))
    record('N072-section-A', dict(x=[q['x0'], q['x1']], y=[q['y0'], q['y1']], cutZ=[q['zA'], q['zB']], stepAtX=q['xs'], looking='-Z (south), bay to the right', px=[W, H], pxPerFt=PPF, figures=len(figs)))
    print('section', W, H, cam.r)

def stair():
    q = STAIR; W = math.ceil((q['z1'] - q['z0']) * PPF); H = int((q['y1'] - q['y0']) * PPF)
    sc = Scene(); P, T, col, src = saved(by_plane([1, 0, 0], q['x'], below=False), region=(1250, 1345, -1990, -1930)); sc.add(P, T, col, 'saved', group=src)
    figs = [f for f in people('day') if f['x'] > q['x'] + .6 and q['z0'] < f['z'] < q['z1']]; figures(sc, figs); sc.done()
    cz = (q['z0'] + q['z1']) / 2; cy = (q['y0'] + q['y1']) / 2
    cam = Camera((1200, cy, cz), (1300, cy, cz), W, H, ortho_height=q['y1'] - q['y0'])
    sun = (-.5, .78, .3); sh = R.shadow_map(sc, sun, (1270, 8, cz), size=2400, extent=90)
    im, info = R.render(sc, cam, sun=sun, ambient=.68, shadows=sh, bg=(0, 0, 0), poche=(247 / 255, 246 / 255, 245 / 255), edge_strength=.5, dim=.86)
    im.convert('RGB').save(ILL / 'N072-section-B-stair.png', dpi=(300, 300))
    record('N072-section-B-stair', dict(z=[q['z0'], q['z1']], y=[q['y0'], q['y1']], cutX=q['x'], looking='+X (toward the bay)', right='+Z' if cam.r[2] > 0 else '-Z', px=[W, H], pxPerFt=PPF))
    print('stair', W, H, cam.r)

if __name__=='__main__':
    import gc

    for task in sys.argv[1:]:
        {'plan':plan,'evening':lambda:plan('evening'),'mezz':mezz,'section':section,'stair':stair}[task]()
        gc.collect()
