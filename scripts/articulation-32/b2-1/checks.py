"""Independent plan checks for the N072 pilot on a 0.2 ft occupancy grid cut from the saved model.
Obstacles: every saved triangle between 0.35 ft and 6.6 ft above the ground floor finish. Geometric screening only, not a code review."""
import json, heapq, re
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union
import model as Mo, pilot
from model import GROUND, MEZZ, OUT

CELL = .2; X0, X1, Z0, Z1 = 1238.0, 1312.0, -2052.0, -1936.0
NX = int((X1 - X0) / CELL); NZ = int((Z1 - Z0) / CELL)
ij = lambda x, z: (int((x - X0) / CELL), int((z - Z0) / CELL))
xz = lambda i, j: (X0 + (i + .5) * CELL, Z0 + (j + .5) * CELL)

def elements(pattern):
    P, T, tm, meta, _ = Mo.northern(); out = []
    for i, m in enumerate(meta):
        tri = T[tm == i]
        for name, s, c in m['elements']:
            if re.search(pattern, name):
                t = tri[s // 3:(s + c) // 3]
                if len(t): p = P[t.reshape(-1)]; out.append(dict(name=name, lo=p.min(0), hi=p.max(0), c=p.mean(0), P=p))
    return out

def element_mask(pattern):
    """Boolean mask over the saved triangles whose element name matches."""
    P, T, tm, meta, _ = Mo.northern(); mask = np.zeros(len(T), bool)
    for i, m in enumerate(meta):
        idx = np.nonzero(tm == i)[0]
        for name, s_, c in m['elements']:
            if re.search(pattern, name): mask[idx[s_ // 3:(s_ + c) // 3]] = True
    return mask

def grids(shift=None, pattern=r'^N072 / Controlled consultation'):
    """shift = (dx, dz) moves the matching saved elements in the test grid only (proposal screening)."""
    P, T, tm, meta, _ = Mo.northern(); mats = np.array([m['material'] for m in meta]); names = [m['name'] for m in meta]
    if shift:
        v = np.unique(T[element_mask(pattern)]); P = P.copy(); P[v, 0] += shift[0]; P[v, 2] += shift[1]
    sel = Mo.window(P, T, X0 - 2, X1 + 2, Z0 - 2, Z1 + 2); T1 = T[sel]; g1 = tm[sel]
    # walkable floor: any upward-facing saved surface within 0.3 ft below and 0.15 ft above the ground floor finish
    tp = P[T1]; nrm = np.cross(tp[:, 1] - tp[:, 0], tp[:, 2] - tp[:, 0]); nl = np.linalg.norm(nrm, axis=1); nl[nl == 0] = 1
    up = np.abs(nrm[:, 1]) / nl > .7
    tf = T1[up & (tp[:, :, 1].max(1) < GROUND + .15) & (tp[:, :, 1].min(1) > GROUND - .3)]
    floor = Image.new('1', (NX, NZ)); d = ImageDraw.Draw(floor)
    for t in tf: d.polygon([((P[v, 0] - X0) / CELL, (P[v, 2] - Z0) / CELL) for v in t], fill=1)
    floor = np.array(floor).T                                    # [i (x), j (z)]
    Pc, Tc, I = Mo._clip_full(P, T1, (GROUND + 6.6) - P[:, 1]); Pc, Tc, I2 = Mo._clip_full(Pc, Tc, Pc[:, 1] - (GROUND + .35))
    ob = Image.new('1', (NX, NZ)); d = ImageDraw.Draw(ob)
    for t in Tc:
        q = [((Pc[v, 0] - X0) / CELL, (Pc[v, 2] - Z0) / CELL) for v in t]; d.polygon(q, fill=1, outline=1)
    ob = np.array(ob).T
    free = floor & ~ob
    clear = ndimage.distance_transform_edt(free) * CELL          # distance to the nearest obstacle or floor edge, feet
    return floor, ob, free, clear

def snap(clear, x, z, r=2.0, need=1.5):
    i0, j0 = ij(x, z); k = int(r / CELL); best = None
    for i in range(max(0, i0 - k), min(NX, i0 + k + 1)):
        for j in range(max(0, j0 - k), min(NZ, j0 + k + 1)):
            if clear[i, j] >= min(need, clear[max(0, i0 - k):i0 + k + 1, max(0, j0 - k):j0 + k + 1].max()) - 1e-6:
                dd = (i - i0) ** 2 + (j - j0) ** 2
                if best is None or dd < best[0]: best = (dd, i, j)
    return best[1], best[2]

def widest(clear, a, b):
    """Largest clear width (ft) for which a and b are connected, by bisection on the clearance threshold."""
    lo, hi = 0.0, 12.0
    for _ in range(18):
        mid = (lo + hi) / 2; lab, n = ndimage.label(clear >= mid / 2)
        if lab[a] and lab[a] == lab[b]: lo = mid
        else: hi = mid
    return lo

def route(clear, a, b, width=3.0):
    ok = clear >= width / 2 - 1e-6
    if not (ok[a] and ok[b]): return None
    dist = np.full(clear.shape, np.inf); prev = {}; dist[a] = 0; pq = [(0.0, a)]
    nb = [(1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.4142), (1, -1, 1.4142), (-1, 1, 1.4142), (-1, -1, 1.4142)]
    while pq:
        dcur, u = heapq.heappop(pq)
        if u == b: break
        if dcur > dist[u]: continue
        for di, dj, w in nb:
            v = (u[0] + di, u[1] + dj)
            if 0 <= v[0] < NX and 0 <= v[1] < NZ and ok[v]:
                nd = dcur + w * (1 + .6 / max(clear[v], .5))       # prefer the middle of the passage
                if nd < dist[v]: dist[v] = nd; prev[v] = u; heapq.heappush(pq, (nd, v))
    if b not in prev: return None
    p = [b]
    while p[-1] != a: p.append(prev[p[-1]])
    pts = [xz(*c) for c in p[::-1]]; line = LineString(pts).simplify(.35); worst = min(p, key=lambda c: clear[c])
    return dict(points=[[round(x, 2), round(z, 2)] for x, z in line.coords], lengthFt=round(line.length, 1), narrowestFt=round(2 * float(clear[worst]), 2), narrowestAt=[round(v, 2) for v in xz(*worst)], testedWidthFt=round(width, 2))

def spots(free, clear, n=20, spacing=3.6, need=1.15):
    """Standing positions for the evening proposal: free floor south of the consultation room with at least `need` ft radius, spaced apart."""
    rng = np.random.default_rng(72); out = []
    inwc = lambda x, z: 1290.6 < x < 1300.6 and -2036.0 < z < -2025.4            # saved washroom enclosure
    cand = [(i, j) for i in range(0, NX, 3) for j in range(0, NZ, 3) if clear[i, j] >= need and -2037.0 < xz(i, j)[1] < -1976.5 and not inwc(*xz(i, j)) and np.hypot(xz(i, j)[0] - 1295.75, xz(i, j)[1] + 2040.88) > 5.0]
    order = rng.permutation(len(cand))
    # prefer the bay side: sort by distance to the bay glazing proxy (larger X first) with some shuffle
    cand = sorted([cand[k] for k in order], key=lambda c: -(xz(*c)[0]) * .35 + rng.uniform(0, 9))
    for c in cand:
        p = np.array(xz(*c))
        if all(np.linalg.norm(p - q) >= spacing for q in out): out.append(p)
        if len(out) >= n: break
    return [(float(p[0]), float(p[1])) for p in out]

def run():
    floor, ob, free, clear = grids(); seats = pilot.saved_seats(); day = pilot.day(seats); eve = pilot.evening(seats, spots(free, clear))
    jamb = elements(r'^N4 / threshold / jamb'); leaf = elements(r'^N4 / threshold / outward open leaf')[0]
    ja, jb = jamb[0]['c'][[0, 2]], jamb[1]['c'][[0, 2]]; n4 = (ja + jb) / 2; wid = np.linalg.norm(ja - jb)
    jw = max(np.ptp(j['P'][:, [0, 2]] @ ((jb - ja) / wid)) for j in jamb)
    nrm = np.array([-(jb - ja)[1], (jb - ja)[0]]) / wid
    tac = np.mean([e['c'][[0, 2]] for e in elements(r'^N4 / threshold / tactile strip')], axis=0)
    if (tac - n4) @ nrm < 0: nrm = -nrm                                # outward: toward the exterior tactile strip
    slide = elements(r'Controlled consultation / sliding screen')[0]; track = elements(r'Controlled consultation / sliding track')[0]
    wc = elements(r'^N-03 / washroom / support / (jamb|inward door leaf)')
    tread = sorted(elements(r'^N072 / open stair / ash tread'), key=lambda e: e['c'][1]); sill = elements(r'^N072 / open stair / top sill')[0]
    rises = np.diff([t['hi'][1] for t in tread]); goings = np.abs(np.diff([t['c'][2] for t in tread]))
    doors = dict(N4=dict(center=n4.round(2).tolist(), outward=nrm.round(3).tolist(), betweenJambCentresFt=round(float(wid), 2), clearBetweenJambsFt=round(float(wid - jw), 2), leafFt=round(float(np.linalg.norm((leaf['hi'] - leaf['lo'])[[0, 2]])), 2), swing='outward (saved)'),
                 consultation=dict(center=[round(float(slide['c'][0]), 2), round(float(slide['c'][2]), 2)], slidingLeafFt=round(float(np.ptp(slide['P'][:, 2])), 2), trackFt=round(float(np.ptp(track['P'][:, 2])), 2), swing='sliding (saved)'),
                 washroom=dict(leafFt=round(float(max(np.linalg.norm((e['hi'] - e['lo'])[[0, 2]]) for e in wc if 'leaf' in e['name'])), 2), swing='inward (saved)'))
    stair = dict(treads=len(tread), risers=len(tread) + 1, riseFt=round(float(np.median(rises)), 3), goingFt=round(float(np.median(goings)), 3), widthFt=round(float(np.ptp(tread[0]['P'][:, 0])), 2),
                 footZ=round(float(max(t['hi'][2] for t in tread)), 2), headZ=round(float(sill['lo'][2]), 2), x=[round(float(tread[0]['lo'][0]), 2), round(float(tread[0]['hi'][0]), 2)], floorToFloorFt=round(MEZZ - GROUND, 2), flights=1, landings=0)
    pts = dict(N4=tuple(n4 - nrm * 2.5), consultation=(slide['c'][0] - 2.2, slide['c'][2]), stairFoot=(1260.0, stair['footZ'] + 2.5), critique=(1283.6, -1999.3), northEdge=(1262.0, -1939.5))
    cells = {k: snap(clear, *v) for k, v in pts.items()}
    def links(clear, cells):
        out = {}
        for a_, b_ in (('consultation', 'N4'), ('critique', 'N4'), ('stairFoot', 'N4'), ('stairFoot', 'northEdge'), ('consultation', 'stairFoot')):
            w = widest(clear, cells[a_], cells[b_]); r3 = route(clear, cells[a_], cells[b_], 3.0)
            out[a_ + '-' + b_] = dict(widestClearFt=round(w, 2), threeFootRoute=r3, widestRoute=None if r3 else route(clear, cells[a_], cells[b_], max(w - .06, .5)))
        return out
    routes = links(clear, cells)
    P1 = r'^boundary-1-ground / (work bay screen|borrowed light transom) 0-54$'
    saved_n = Mo._cache['n']; m1 = element_mask(P1); Pn, Tn, tmn, metan, xn = saved_n
    Mo._cache['n'] = (Pn, Tn[~m1], tmn[~m1], metan, xn)
    try:
        f2, o2, fr2, clear2 = grids(); cells2 = {k: snap(clear2, *v) for k, v in pts.items()}; r1 = links(clear2, cells2)
    finally: Mo._cache['n'] = saved_n
    scr = [e for e in elements(P1)]
    alt = grids((-1.5, 0.0)); calt = {k: snap(alt[3], *v) for k, v in dict(pts, consultation=(pts['consultation'][0] - 1.5, pts['consultation'][1])).items()}
    proposal = dict(P1=dict(change='open the 7 ft timber work-bay screen and borrowed-light transom 0-54 beside the consultation room (Production 3.1 fit-out); nothing else moves',
                            element=[dict(name=e['name'], lo=e['lo'].round(2).tolist(), hi=e['hi'].round(2).tolist()) for e in scr], routes=r1,
                            alternative=dict(change='move the consultation enclosure 1.5 ft toward the street instead', stairFootToN4WidestFt=round(widest(alt[3], calt['stairFoot'], calt['N4']), 2), note='narrows the space in front of its sliding door; not preferred')),
                    P2=dict(change='move the low team rail on the bay side of the critique table 1.8 ft toward the bay', reason='the two bay-side chairs sit 0.6 ft from the rail and cannot be pulled out',
                            result='about 2.4 ft behind the chair backs and 3.0 ft between rail and bay wall (measured on the grid at Z -1999.3: rail face X 1282.7, wall X 1287.5)'))
    chairs = []
    for f in [dict(where=x['name'], x=x['x'], z=x['z'], facing=x['facing']) for x in seats if x['level'] == GROUND and not x['bench']]:
        fw = np.array([np.cos(f['facing']), np.sin(f['facing'])]); p = np.array([f['x'], f['z']]); dist = None
        for s in np.arange(1.25, 9, CELL / 2):
            c = ij(*(p - fw * s))
            if not (0 <= c[0] < NX and 0 <= c[1] < NZ) or not free[c]: dist = s; break
        chairs.append(dict(seat=f['where'], x=round(f['x'], 1), z=round(f['z'], 1), clearBehindSeatBackFt=round(float(dist - .85), 2) if dist else None))
    stand = []
    for name, figs in (('day', day), ('evening', eve)):
        for f in figs:
            if f['pose'] == 'sit' or f['floor'] != GROUND + 0 or f['kind'] == 'walking': continue
            c = ij(f['x'], f['z']); stand.append(dict(set=name, where=f['where'], x=f['x'], z=f['z'], onFloor=bool(floor[c]), clearRadiusFt=round(float(clear[c]), 2)))
    south = np.zeros_like(free); south[:, :ij(X0, -1975.0)[1]] = True
    inrect = np.zeros_like(free); i0, j0 = ij(Mo.RECT[0], Mo.RECT[1]); i1, j1 = ij(Mo.RECT[2], Mo.RECT[3]); inrect[max(i0, 0):i1, max(j0, 0):j1] = True; south &= inrect
    area = lambda m: round(float(m.sum()) * CELL * CELL)
    res = dict(method='0.2 ft grid; obstacles = saved model between 0.35 and 6.6 ft above the ground floor finish; clearance = distance to the nearest obstacle or floor edge. Geometric screening, not a code or accessibility review.',
               doors=doors, stair=stair, routes=routes, proposal=proposal, chairs=chairs, standing=stand,
               floorFt2=dict(studyWindowGround=area(floor), southOfConsultation=area(floor & south), freeSouth=area(free & south), standingWidthSouth=area((clear >= 1.0) & south)),
               eveningFigures=len(eve))
    OUT.mkdir(exist_ok=True); (OUT / 'Checks.json').write_text(json.dumps(res, indent=1))
    im = np.zeros((NX, NZ, 3), np.uint8); im[floor] = (40, 60, 80); im[free] = (np.clip(clear[free] / 4, 0, 1)[:, None] * np.array([120, 200, 255])).astype(np.uint8); im[ob & floor] = (255, 255, 255)
    Image.fromarray(im[:, ::-1]).resize((NZ * 2, NX * 2)).save('../../../tmp/b2/grid.png')
    return res

if __name__ == '__main__':
    r = run(); print(json.dumps({k: r[k] for k in ('stair', 'floorFt2', 'eveningFigures')}))
    for k, v in r['proposal']['P1']['routes'].items(): print('P1', k, v['widestClearFt'])
    print('alt', r['proposal']['P1']['alternative'])
    for k, v in r['routes'].items(): print(k, v['widestClearFt'], v['threeFootRoute'] and (v['threeFootRoute']['lengthFt'], v['threeFootRoute']['narrowestFt']), v['widestRoute'] and (v['widestRoute']['lengthFt'], v['widestRoute']['narrowestAt']))
    for c in r['chairs']: print(c)
    for s in r['standing']: print(s['set'], s['where'][:30], round(s['x'], 1), round(s['z'], 1), s['onFloor'], s['clearRadiusFt'])
