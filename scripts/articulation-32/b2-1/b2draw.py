"""B2.1 / N072 drawings rendered from one scene: corrected Production 3.1 Northern model (model.CORRECTIONS) + Miami context + B1 landscape + figures,
with the proposed waterfront connection as a separate, distinguished mesh.
  python -B b2draw.py plan | evening | section | stair | view [test]
Each writes a PNG to production-3.2/v1/b2/illustrations and its geometry record to Drawings.json."""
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

def context(sc, region=None, proposed=True):
    Pc, Tc, kc, mc, _ = source.context(); names = np.array([m['trail'][1] for m in mc])
    for nm, c in CONTEXT.items():
        s = names[kc] == nm; t = Tc[s]
        if region is not None: t = t[window(Pc, t, *region)]
        if len(t): sc.add(Pc, t, rgb(c), nm, group=800000 + list(CONTEXT).index(nm))
    Pl, Tl, tml, ml, _ = source.load_glb(B1 / 'Landscape.glb'); mats = np.array([m['material'] for m in ml])
    sc.add(Pl, Tl, np.array([rgb(R.NATURAL.get(m, '#cfc5b0')) for m in mats])[tml], 'landscape', group=700000 + tml)
    if proposed:
        st, Pw, Tw = Mo.waterfront(); sc.add(Pw, Tw, rgb(PROPOSED), 'proposed', group=760000)

PROPOSED = '#D6AD4F'      # proposed work: project gold, never used for saved construction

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
    q = PLAN; W = int((q['z1'] - q['z0']) * PPF); H = int((q['x1'] - q['x0']) * PPF); small = which != 'day'
    if small: q = dict(q, x0=1262.0, x1=1308.0, z0=-2046.0, z1=-1974.0); W = int((q['z1'] - q['z0']) * 25); H = int((q['x1'] - q['x0']) * 25)
    sc = Scene(); P, T, col, src = saved(by_plane([0, 1, 0], q['cut'])); sc.add(P, T, col, 'saved', group=src)
    context(sc, region=(1180, 1420, -2110, -1880))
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
    a = np.asarray(im, np.float32); k = (np.asarray(m, np.float32) / 255)[..., None]; im = Image.fromarray((a * (.42 + .58 * k)).astype(np.uint8))
    name = 'N072-plan-ground' if which == 'day' else 'N072-plan-evening'; im.save(ILL / (name + '.png'), dpi=(300, 300) if not small else (200, 200))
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
    step = lambda P, T, src: tuple(np.concatenate(v) if i else v for i, v in enumerate([None]))   # placeholder (replaced below)
    def stepped(P, T, src):
        a = chain(by_plane([1, 0, 0], q['xs']), by_plane([0, 0, 1], q['zA']))(P, T, src)
        b = chain(by_plane([1, 0, 0], q['xs'], below=False), by_plane([0, 0, 1], q['zB']))(P, T, src)
        return np.vstack([a[0], b[0]]), np.vstack([a[1], b[1] + len(a[0])]), np.concatenate([a[2], b[2]])
    sc = Scene(); P, T, col, src = saved(stepped, region=(1200, 1345, -2085, -1930)); sc.add(P, T, col, 'saved', group=src)
    # context and landscape cut by the same stepped surface
    Pc, Tc, kc, mc, _ = source.context(); names = np.array([m['trail'][1] for m in mc]); selc = window(Pc, Tc, 1150, 1480, -2140, -1900)
    Pq, Tq, sq = stepped(Pc, Tc[selc], kc[selc]); cols = np.array([rgb(CONTEXT.get(n, '#777777')) for n in names])[sq]; sc.add(Pq, Tq, cols, 'context', group=800000 + sq)
    st_, Pw, Tw = Mo.waterfront(); Pw2, Tw2, sw = stepped(Pw, Tw, np.zeros(len(Tw), int)); sc.add(Pw2, Tw2, rgb(PROPOSED), 'proposed', group=760000)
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
    q = STAIR; W = int((q['z1'] - q['z0']) * PPF); H = int((q['y1'] - q['y0']) * PPF)
    sc = Scene(); P, T, col, src = saved(by_plane([1, 0, 0], q['x'], below=False), region=(1250, 1345, -1990, -1930)); sc.add(P, T, col, 'saved', group=src)
    figs = [f for f in people('day') if f['x'] > q['x'] + .6 and q['z0'] < f['z'] < q['z1']]; figures(sc, figs); sc.done()
    cz = (q['z0'] + q['z1']) / 2; cy = (q['y0'] + q['y1']) / 2
    cam = Camera((1200, cy, cz), (1300, cy, cz), W, H, ortho_height=q['y1'] - q['y0'])
    sun = (-.5, .78, .3); sh = R.shadow_map(sc, sun, (1270, 8, cz), size=2400, extent=90)
    im, info = R.render(sc, cam, sun=sun, ambient=.68, shadows=sh, bg=(0, 0, 0), poche=(247 / 255, 246 / 255, 245 / 255), edge_strength=.5, dim=.86)
    im.convert('RGB').save(ILL / 'N072-section-B-stair.png', dpi=(300, 300))
    record('N072-section-B-stair', dict(z=[q['z0'], q['z1']], y=[q['y0'], q['y1']], cutX=q['x'], looking='+X (toward the bay)', right='+Z' if cam.r[2] > 0 else '-Z', px=[W, H], pxPerFt=PPF))
    print('stair', W, H, cam.r)

VIEWS = {'i': dict(eye=(1265.0, GROUND + 5.25, -1956.0), at=(1293.0, GROUND + 7.0, -2004.0), fov=64)}          # B2 camera (horizontal field 112 degrees)

def shifted(sideways, back, yaw, hfov, eye_h=5.4, drop=.5):
    """B2.1 camera from the B2 camera: sideways (ft, + to the right), back (ft, along the B2 sight line), yaw (deg), horizontal field."""
    e0 = np.array(VIEWS['i']['eye']); a0 = np.array(VIEWS['i']['at']); d0 = (a0 - e0)[[0, 2]]; d0 /= np.linalg.norm(d0); side = np.array([-d0[1], d0[0]])
    p = e0[[0, 2]] + side * sideways - d0 * back; c, s = np.cos(np.radians(yaw)), np.sin(np.radians(yaw))
    dv = np.array([c * d0[0] - s * d0[1], s * d0[0] + c * d0[1]]) * 50
    eye = (float(p[0]), GROUND + eye_h, float(p[1])); return dict(eye=eye, at=(eye[0] + dv[0], eye[1] - drop, eye[2] + dv[1]), hfov=hfov, sideways=sideways, back=back, yaw=yaw)

for k, v in dict(j=(-3, 0, -5, 65), k=(-3, 2, -10, 72), l=(-3, 4, -10, 72), m=(-3, 6, -10, 65), n=(-3, 0, -5, 80), o=(-1.5, 2, -5, 72), p=(-1.5, 1, -12, 75), q=(-2, 1, -15, 78), r=(0, 1, -12, 78), s=(-1.5, 0, -10, 80)).items(): VIEWS[k] = shifted(*v)

CHOSEN = 'r'      # B2.1 standing position: see View-study.json and production-3.2-b2-1-technical.md

def view(key=CHOSEN, W=5400, H=2290, name=None):
    v = dict(VIEWS[key])
    if 'hfov' in v: v['fov'] = float(np.degrees(2 * np.arctan(np.tan(np.radians(v['hfov']) / 2) * H / W)))
    sc = Scene(); P, T, col, src = saved(region=(1150, 1345, -2120, -1880)); sc.add(P, T, col, 'saved', group=src)
    context(sc); figures(sc, people('day')); sc.done()
    cam = Camera(v['eye'], v['at'], W, H, fov=v['fov'])
    sun = (.74, .52, -.42); sh = R.shadow_map(sc, sun, (1280, 5, -1990), size=4200, extent=200)
    im, info = R.render(sc, cam, sun=sun, ambient=.60, shadows=sh, sky=((.56, .72, .88), (.90, .93, .95)), edge_strength=.42, daylight=True, fog=(140, 2200, .55, (.84, .89, .93)))
    im = im.convert('RGB')
    name = name or 'N072-view-toward-bay'; im.save(ILL / (name + '.png'), dpi=(300, 300))
    if name == 'N072-view-toward-bay': record(name, dict(eye=list(v['eye']), at=list(v['at']), fovVerticalDeg=round(v['fov'], 2), fovHorizontalDeg=v.get('hfov'), eyeHeightFt=round(v['eye'][1] - GROUND, 2), sunTowards=list(sun), px=[W, H], camera=key, sideways=v.get('sideways'), back=v.get('back'), yaw=v.get('yaw')))
    print('view', key, W, H)

if __name__ == '__main__':
    t = sys.argv[1]
    if t == 'plan': plan('day')
    elif t == 'evening': plan('evening')
    elif t == 'section': section()
    elif t == 'mezz': mezz()
    elif t == 'stair': stair()
    elif t == 'test':
        for k in sys.argv[2:] or VIEWS: view(k, 1500, 636, 'test-' + k)
    elif t == 'view': view(sys.argv[2] if len(sys.argv) > 2 else CHOSEN)
