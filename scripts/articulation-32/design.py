"""Stage A / Production 3.2 - plan design of the inter-cluster Stepped Amphitheater extension.

The extension reuses the saved formation rule of rule id `vertical-walls` (Stepped Amphitheater): banks rise away
from a low stage, one 0.96 ft bank for each 3.5 ft of offset. The stages of the extension are the shared court at
the drive crossing, the inner court edge, and the developed terrace levels that already reach the two attachment
boundaries. Nothing here edits the saved clusters or Production 3.1. World feet, plan = (X, Z), Y up."""
import numpy as np
from scipy.interpolate import splprep, splev
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, substring
from shapely import affinity
import source
from raster import topdown

RISE, RUN = 0.96, 3.5                             # verified saved bank rise and tread
T1, T2, T3, T4 = 3.223, 5.143, 6.103, 9.943       # Production 3.1 developed principal terraces (world Y)
G = T1 - 2 * RISE                                 # 1.303 shared court and drive: two saved banks below T1
SITE = 0.6533                                     # inherited site slab
HALF = RISE / 2                                   # 0.48 walking riser (existing `garden half riser` precedent)
KTOP = 4
def LEVEL(k): return G + RISE * k                 # k0 court, k1 seat bank, k2 = T1, k3 seat bank, k4 = T2

DRIVE_Z, DRIVE_W, SHY, CLEAR_H = -2126.0, 26.0, 2.0, 13.5
def CURB(z): return 1055.7 + 0.0382 * (z + 2240.0)        # near kerb of the public street (Miami context mesh)
def STREET_Y(z): return 2.60 + 0.00474 * (z + 2320.0)     # modelled street surface beside the kerb
SIDEWALK = 8.0
APRON = 27.0                                      # street-to-court transition, about 8 percent
HEAD_X, HEAD_HALF, DRIVE_X1 = (1312.0, 1332.0), 60.0, 1332.0
BAY = dict(x0=1196.0, x1=1246.0, w=12.0)
CROSS_X = 1150.0
NECK_X = (1280.0, 1296.0)
RADIUS = 28.0

CTRL = [(1074.2, -2292.5, 12.6), (1076.5, -2274, 14.0), (1081.0, -2254, 17.5), (1088.5, -2229, 22.5), (1100.5, -2202, 23),
        (1116, -2176, 23), (1133, -2153, 23), (1145, -2137, 23), (1150, -2126, 23), (1155, -2115, 23), (1164, -2100, 23),
        (1176, -2083, 23), (1188.5, -2066, 23.5), (1197.5, -2052.5, 24), (1205, -2042, 24)]
W1_PLAZA, W1_EAST, W2 = 21.0, 14.0, 7.0           # depth of the T1 landing at the plaza, the T1 terrace, and T1 bays at the buildings
PLANTER, LANE = 4.0, 5.0

def spline(ctrl, n=600):
    c = np.array(ctrl, float)
    tck, _ = splprep([c[:, 0], c[:, 1], c[:, 2]], s=0, k=3)
    t = np.linspace(0, 1, n)
    x, z, w = splev(t, tck)
    dx, dz, _ = splev(t, tck, der=1)
    ddx, ddz, _ = splev(t, tck, der=2)
    nrm = np.hypot(dx, dz)
    left = np.stack([-dz / nrm, dx / nrm], 1)     # unit normal toward the street (west, high) side
    pts = np.stack([x, z], 1)
    curv = np.abs(dx * ddz - dz * ddx) / nrm ** 3
    s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(z)))])
    return pts, left, w, s, curv

def parts(g, amin=0.0):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty and p.area > amin]

def clean(g, amin=1.0):
    return unary_union(parts(g.buffer(0), amin)) if not g.is_empty else Polygon()

def boundary_levels(rec, name, seg, step=1.0, inset=1.6):
    """Developed Production 3.1 surface along an attachment segment, sampled just inside the territory."""
    P, T, tm, meta, mats = source.building(name)
    c = np.array(seg.coords)
    x0, x1, z0, z1 = c[:, 0].min() - 12, c[:, 0].max() + 12, c[:, 1].min() - 12, c[:, 1].max() + 12
    ppf = 8
    zb, ib = topdown(P, T, x0, x1, z0, z1, ppf, ymax=12.0)
    out, terr = [], rec['territory']
    for d in np.arange(step / 2, seg.length, step):
        p = seg.interpolate(d); a = seg.interpolate(max(d - .4, 0)); b = seg.interpolate(min(d + .4, seg.length))
        t = np.array([b.x - a.x, b.y - a.y]); t /= np.linalg.norm(t); n = np.array([-t[1], t[0]])
        ys = []
        for dd in (inset, inset + 1.2, inset + 2.4):
            for sg in (1, -1):
                q = np.array([p.x, p.y]) + sg * n * dd
                if terr.contains(Point(q)): break
            i, j = int((q[0] - x0) * ppf), int((q[1] - z0) * ppf)
            if zb[i, j] > 0: ys.append(zb[i, j])
        y = float(np.median(ys)) if ys else float('nan')
        out.append((float(d), y, int(np.clip(round((y - G) / RISE), 0, 9)) if ys else None))
    return out

def runs(levels, seg):
    kmap = lambda k: None if k is None else (0 if k <= 0 else 2 if k <= 2 else KTOP)
    res, start, cur = [], None, 'x'
    for d, y, k in levels:
        kk = kmap(k)
        if kk != cur:
            if cur != 'x': res.append((start, d - .5, cur))
            start, cur = d - .5, kk
    res.append((start, levels[-1][0] + .5, cur))
    return [dict(a=a, b=b, k=k, line=substring(seg, max(a, 0), min(b, seg.length))) for a, b, k in res if b - a >= 1.5 and k is not None]

def fillet(cx, cz, sx, sz, r=RADIUS):
    sq = box(min(cx, cx + sx * r), min(cz, cz + sz * r), max(cx, cx + sx * r), max(cz, cz + sz * r))
    return sq.difference(Point(cx + sx * r, cz + sz * r).buffer(r, 48))

def build():
    S, N = source.recover('Southern'), source.recover('Northern')
    AS = S['perimeter'][0]
    AN = [g for g in N['perimeter'] if g.centroid.y < -2000][0]
    pts, left, hw, s, curv = spline(CTRL)
    Lp, Rp = pts + left * hw[:, None], pts - left * hw[:, None]
    band0 = Polygon(np.vstack([Lp, Rp[::-1]])).buffer(0)
    zones = unary_union([S['zone'], N['zone']])
    band = max(parts(band0.difference(zones)), key=lambda g: g.area)
    nonVW = zones.boundary.difference(unary_union([AS.buffer(.6), AN.buffer(.6)]))
    band = max(parts(band.difference(nonVW.buffer(2.0))), key=lambda g: g.area).buffer(0)
    ic = int(np.argmin(np.hypot(pts[:, 0] - CROSS_X, pts[:, 1] - DRIVE_Z)))

    # ---- vehicle way -------------------------------------------------------------------------
    xc = CURB(DRIVE_Z); z0, z1 = DRIVE_Z - DRIVE_W / 2, DRIVE_Z + DRIVE_W / 2
    drive = box(xc, z0, DRIVE_X1, z1)
    head = box(HEAD_X[0], DRIVE_Z - HEAD_HALF, HEAD_X[1], DRIVE_Z + HEAD_HALF)
    fil = [fillet(HEAD_X[0], z0, -1, -1), fillet(HEAD_X[0], z1, -1, 1)]
    apr = [fillet(xc, z0, 1, -1), fillet(xc, z1, 1, 1)]
    bay = box(BAY['x0'], z0 - BAY['w'], BAY['x1'], z0)
    taper = unary_union([Polygon([(BAY['x0'] - 14, z0), (BAY['x0'], z0 - BAY['w']), (BAY['x0'], z0)]), Polygon([(BAY['x1'] + 14, z0), (BAY['x1'], z0 - BAY['w']), (BAY['x1'], z0)])])
    vehicle = unary_union([drive, head, bay, taper] + fil + apr).buffer(0)
    clear = unary_union([drive.buffer(SHY, join_style=2), head.buffer(SHY, join_style=2), bay.buffer(.5, join_style=2), taper] + [f.buffer(SHY) for f in fil + apr]).buffer(0)

    # ---- stages --------------------------------------------------------------------------------
    plaza = unary_union([clear.buffer(RUN / 2 + .25).intersection(band0.buffer(8)), Point(pts[ic]).buffer(DRIVE_W / 2 + SHY + 7, 64).intersection(band0.buffer(4))])
    east_out = Polygon(np.vstack([Rp, (Rp - left * 80)[::-1]])).buffer(0).difference(band0).difference(zones.buffer(3.0))
    east_out = unary_union(parts(east_out, 200))
    lvS, lvN = boundary_levels(S, 'Southern', AS), boundary_levels(N, 'Northern', AN)
    rS, rN = runs(lvS, AS), runs(lvN, AN)
    allruns = rS + rN
    floor_runs = [r['line'] for r in allruns if r['k'] == 0]          # existing amphitheater floor at the boundary
    t1_cells = [r['line'].buffer(W2, cap_style=2) for r in allruns if r['k'] == 2]
    t2_lines = [r['line'] for r in allruns if r['k'] == KTOP]

    tmpl = []
    for rec in (S, N):
        for g in parts(rec['stage']):
            if 60 < g.area < 150: tmpl.append(affinity.translate(g, -g.centroid.x, -g.centroid.y))
    tmpl.sort(key=lambda g: g.area)
    places = [(-64, 13.5, 20, 'garden'), (-94, 14.5, 110, 'deck'), (-124, 13.5, 200, 'garden'), (58, 13.5, 40, 'deck'), (80, 13.0, 150, 'garden')]
    pockets = []
    for i, (ds, off, rot, kind) in enumerate(places):
        j = int(np.argmin(np.abs(s - (s[ic] + ds)))); c0 = Rp[j] + left[j] * off
        ti = (i * 3 + 2) % len(tmpl)
        g = affinity.translate(affinity.rotate(tmpl[ti], rot, origin=(0, 0)), c0[0], c0[1])
        if g.distance(AN) < 12 or g.distance(AS) < 6 or not band.contains(g): continue
        pockets.append(dict(id=f'P{len(pockets)+1}', kind=kind, ring=g, template=ti, station=float(s[j])))

    def within(stages, d):
        gs = [g.buffer(d, 32) for g in stages if not g.is_empty]
        return unary_union(gs) if gs else Polygon()
    pk = [p['ring'] for p in pockets]
    le = {0: unary_union([plaza, within(floor_runs, 0.02)]),
          1: unary_union([within([plaza, east_out], RUN), within(floor_runs, RUN)]),
          2: unary_union([within([plaza], RUN + W1_PLAZA), within([east_out], RUN + W1_EAST), within(floor_runs, 2 * RUN), within(pk, RUN)] + t1_cells),
          3: unary_union([within([plaza], 2 * RUN + W1_PLAZA), within([east_out], 2 * RUN + W1_EAST), within(floor_runs, 3 * RUN), within(pk, 2 * RUN)] + [c.buffer(RUN) for c in t1_cells])}
    R, used = {}, Polygon()
    for k in range(KTOP + 1):
        g = (band if k == KTOP else band.intersection(le[k])).difference(used).buffer(0)
        R[k] = g; used = unary_union([used, g])
    # developed T2 shoulders that reach the boundary continue outward; narrow T1 trenches between two T2 fields close
    protect = unary_union(t1_cells + [within(floor_runs, 3 * RUN)])
    mound = unary_union([l.buffer(5.0, cap_style=2) for l in t2_lines]) if t2_lines else Polygon()
    keepS = box(1060, -2293.5, 1088, -2288.3)
    mid = unary_union([R[2], R[3]])
    R4 = unary_union([R[4], mound.intersection(mid).difference(protect), keepS.intersection(band)])
    R4 = unary_union([R4, R4.buffer(4.5).buffer(-4.5).intersection(unary_union([mid, R4])).difference(protect)]).buffer(0)
    mid = mid.difference(R4)
    R3 = mid.intersection(R4.buffer(RUN))
    R2 = mid.difference(R3)
    R = {0: R[0].difference(R4), 1: R[1].difference(R4), 2: R2, 3: R3, 4: R4}
    R = {k: clean(g) for k, g in R.items()}

    # ---- circulation ---------------------------------------------------------------------------
    woff = np.clip(hw * 2 * 0.32, 9.0, PLANTER + LANE + 5.5)
    walk = LineString(Lp - left * woff[:, None])
    lane_pts = Lp - left * (PLANTER + LANE / 2)
    lanes = []
    for name, idx in (('south', range(ic, -1, -1)), ('north', range(ic, len(pts)))):
        idx = list(idx); q = lane_pts[idx]
        out = [i for i, p in enumerate(q) if not plaza.buffer(.5).contains(Point(p))]
        q = q[out[0]:]
        a = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
        prof = [(0.0, G), (0.5, G), (24.5, T1), (30.5, T1), (54.5, T2), (57.0, T2)]
        keep = a <= prof[-1][0]
        q, a = q[keep], a[keep]
        y = np.interp(a, [p[0] for p in prof], [p[1] for p in prof])
        foot = LineString(q).buffer(LANE / 2, cap_style=2).intersection(band)
        lanes.append(dict(id='ramp lane ' + name, pts=q, a=a, y=y, foot=foot, width=LANE, slope='1:12.5', runs=[(0.5, 24.5, G, T1), (30.5, 54.5, T1, T2)], landing=(24.5, 30.5, T1)))
    lane_foot = unary_union([l['foot'] for l in lanes])
    def cross(ds, width=8.0, reach=4.0):
        j = int(np.argmin(np.abs(s - (s[ic] + ds))))
        a = Lp[j] - left[j] * woff[j]; b = Rp[j] - left[j] * reach
        return LineString([a, b]).buffer(width / 2, cap_style=2)
    links = [cross(-44), cross(-108), cross(-150), cross(40), cross(68)]
    # flush arrivals at the buildings
    tS = [r for r in rS if r['k'] == 2]; tN = [r for r in rN if r['k'] == 2]
    def arrive(run, back=16.0):
        m = run['line'].interpolate(.5, normalized=True)
        w = walk.interpolate(walk.project(m)); return LineString([w, m]).buffer(4.5, cap_style=2).union(m.buffer(4.5))
    arrivals = [arrive(max(tS, key=lambda r: r['b'] - r['a'])), arrive(max(tN, key=lambda r: r['b'] - r['a']))]
    corridor = unary_union([walk.buffer(5.5, cap_style=2)] + links + arrivals).intersection(band).difference(lane_foot.buffer(.3))
    # walking half risers: the lower half of each 3.5 ft bank tread, 0.48 ft high, only in the corridors
    half = {}
    for k in range(KTOP):
        up = unary_union([R[j] for j in range(k + 1, KTOP + 1)])
        half[k] = clean(R[k].intersection(up.buffer(RUN / 2)).intersection(corridor).difference(lane_foot), .5)
    # street-side planter on the upper terrace
    westEdge = LineString(Lp)
    planter = clean(westEdge.buffer(PLANTER).intersection(R[4]).difference(unary_union([corridor.buffer(.5), lane_foot.buffer(.5), keepS.buffer(.5)])), 12)
    # timber seat edges on the bank treads outside the corridors, 10 ft on / 4 ft off
    slices = []
    for a0 in np.arange(2, s[-1] - 10, 14.0):
        i, j = np.searchsorted(s, a0), np.searchsorted(s, a0 + 10)
        slices.append(Polygon(np.vstack([pts[i:j+1] + left[i:j+1] * 40, (pts[i:j+1] - left[i:j+1] * 40)[::-1]])).buffer(0))
    slices = unary_union(slices)
    seats = {}
    for k in (1, 3):
        low = unary_union([R[j] for j in range(0, k)])
        seats[k] = clean(R[k].intersection(low.buffer(1.6)).intersection(slices).difference(unary_union([corridor.buffer(.6), lane_foot.buffer(.6)])), 3)
    regions = {k: clean(g.difference(lane_foot)) for k, g in R.items()}

    # ---- court, street edge and crossings ----------------------------------------------------
    zmin, zmax = -2306.0, -2038.0
    zz = np.linspace(zmin, zmax, 40)
    sidewalk = Polygon([(CURB(z), z) for z in zz] + [(CURB(z) + SIDEWALK, z) for z in zz[::-1]])
    apron = unary_union([box(xc, z0 - 6, xc + APRON, z1 + 6)] + apr).buffer(0)
    sidewalk = sidewalk.difference(apron)
    # shared court: the ground enclosed by the two polygons (their common hull), the street frontage and the turnaround pad
    frontage = Polygon([(CURB(z) + SIDEWALK, z) for z in zz] + [(1100, zmax), (1100, zmin)])
    court0 = unary_union([zones.convex_hull, frontage, vehicle.buffer(9, join_style=2)]).difference(zones)
    court0 = court0.intersection(Polygon([(CURB(z) + SIDEWALK, z) for z in zz] + [(1500, zmax), (1500, zmin)]))
    court0 = max(parts(court0), key=lambda g: g.area if g.contains(Point(1205, -2100)) else 0)
    cross1 = clean(unary_union([Polygon(np.vstack([Lp[ic-40:ic+41] - left[ic-40:ic+41] * 13.0, (Rp[ic-40:ic+41] + left[ic-40:ic+41] * 13.0)[::-1]]))]).intersection(drive))
    cross2 = box(NECK_X[0], z0, NECK_X[1], z1)
    def tactile(c):
        return clean(c.buffer(SHY + .01, join_style=2).intersection(drive.buffer(SHY, join_style=2).difference(drive)).intersection(box(c.bounds[0], zmin, c.bounds[2], zmax)), .5)
    tact = unary_union([tactile(cross1), tactile(cross2)])
    street_stair = box(1063.5, -2292.5 - 7 * 1.75, 1071.5, -2292.5)
    # rain gardens in the inner court: saved platform outlines at 2.3x
    rain = []
    keepout = unary_union([clear.buffer(6), zones.buffer(10), band.buffer(5), apron.buffer(4), street_stair.buffer(4)])
    for (x, z, rot, ti) in [(1146, -2232, 30, 5), (1180, -2176, 80, 9), (1212, -2096, 140, 3), (1096, -2098, 15, 7), (1087, -2168, 200, 11), (1232, -2176, 60, 2), (1245, -2092, 300, 6)]:
        for sc in (2.3, 1.9, 1.5, 1.2):
            g = affinity.translate(affinity.rotate(affinity.scale(tmpl[ti % len(tmpl)], sc, sc, origin=(0, 0)), rot, origin=(0, 0)), x, z)
            if not g.intersects(keepout) and court0.contains(g):
                rain.append(g); break
    return dict(S=S, N=N, AS=AS, AN=AN, levelsS=lvS, levelsN=lvN, runsS=rS, runsN=rN, band=band, band0=band0, pts=pts, left=left, hw=hw, s=s, curv=curv, ic=ic,
                Lp=Lp, Rp=Rp, drive=drive, vehicle=vehicle, clear=clear, head=head, bay=bay.union(taper), plaza=plaza, regions=regions, pockets=pockets, lanes=lanes,
                walk=walk, corridor=corridor, links=links, half=half, planter=planter, seats=seats, sidewalk=sidewalk, apron=apron, court0=court0,
                cross1=cross1, cross2=cross2, tactile=tact, street_stair=street_stair, rain=rain, zones=zones, templates=tmpl, east_out=east_out)

if __name__ == '__main__':
    d = build()
    print('band %.0f ft2, centreline %.1f ft, min radius %.1f ft, crossing at station %.1f' % (d['band'].area, d['s'][-1], 1 / d['curv'].max(), d['s'][d['ic']]))
    for k, g in d['regions'].items(): print(' k%d %.3f ft  %.0f ft2  parts %d' % (k, LEVEL(k), g.area, len(parts(g))))
    print(' leftover %.2f' % d['band'].difference(unary_union(list(d['regions'].values()) + [l['foot'] for l in d['lanes']])).area)
    for nm, rr in (('S', d['runsS']), ('N', d['runsN'])): print(nm, [(round(r['a'], 1), round(r['b'], 1), r['k']) for r in rr])
    print(' pockets', [(p['id'], p['kind'], round(p['station'])) for p in d['pockets']], 'rain', len(d['rain']), 'half', {k: round(g.area) for k, g in d['half'].items()}, 'seats', {k: round(g.area) for k, g in d['seats'].items()}, 'planter %.0f' % d['planter'].area)
