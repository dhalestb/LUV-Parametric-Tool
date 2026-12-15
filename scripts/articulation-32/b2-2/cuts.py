from studio import context as shoreline, profiles
import json, re
import numpy as np
from shapely.geometry import Polygon, MultiPolygon, LineString, box
from shapely.ops import unary_union
import model as Mo, checks as C, drawing as D
from model import *

CUTMAT = {'retained': 'cut', 'wall': 'cut', 'partition': 'cut', 'acoustic': 'cut', 'roof': 'cut', 'floor': 'cut', 'guard': 'thin', 'timber': 'thin', 'steel': 'thin', 'glass': 'glass', 'terrazzo': 'cut', 'ash': 'cut', 'walk': 'cut'}

def segs(L, g, mats, keepmat, bounds):
    out = {}
    a0, a1, b0, b1 = bounds
    for (p, q), gi in zip(L, g):
        k = keepmat.get(mats[gi])
        if not k: continue
        if max(p[0], q[0]) < a0 or min(p[0], q[0]) > a1 or max(p[1], q[1]) < b0 or min(p[1], q[1]) > b1: continue
        out.setdefault(k, []).append([round(float(p[0]), 3), round(float(p[1]), 3), round(float(q[0]), 3), round(float(q[1]), 3)])
    return out

def footprint(pattern, y0=None, y1=None):
    P, T, tm, meta, _ = Mo.northern(); m = C.element_mask(pattern); t = T[m]
    if y0 is not None: t = t[(P[t][:, :, 1].mean(1) > y0) & (P[t][:, :, 1].mean(1) < y1)]
    polys = [Polygon(P[k][:, [0, 2]]) for k in t]; polys = [p.buffer(.002) for p in polys if p.area > 1e-6]
    u = unary_union(polys).buffer(.02).buffer(-.02)
    return [[[round(x, 3), round(z, 3)] for x, z in g.exterior.coords] for g in getattr(u, 'geoms', [u]) if g.area > .05]

def run():
    P, T, tm, meta, _ = Mo.northern(); mats = np.array([m['material'] for m in meta])
    v = {}
    q = D.PLAN
    # plan cuts: right = X, up = Z (world), stored as (x, z)
    for key, y, bounds in (('ground', GROUND + 4.0, (q['x0'] - 2, q['x1'] + 2, q['z0'] - 2, q['z1'] + 2)), ('mezz', MEZZ + 4.0, (D.MEZZP['x0'] - 2, D.MEZZP['x1'] + 2, D.MEZZP['z0'] - 2, D.MEZZP['z1'] + 2))):
        L, g = cut(P, T, tm, meta, [0, y, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]); v['plan-' + key] = segs(L, g, mats, CUTMAT, bounds)
    v['mezzFloor'] = footprint(r'^N-05 / continuous occupied floor finish')
    v['stairTreads'] = footprint(r'^N072 / open stair / ash tread')
    v['consultation'] = footprint(r'^N072 / Controlled consultation / Controlled consultation / (side screen|back lining|sliding screen)')
    v['screen54'] = footprint(r'^boundary-1-ground / (work bay screen|borrowed light transom) 0-54$')
    v['rail'] = footprint(r'^N072 / Critique table detail / low team rail')
    v['n03Floor'] = footprint(r'^N-03 / continuous occupied floor finish')
    v['washroom'] = footprint(r'^N-03 / washroom / support / (partition|return|wet wall)', GROUND, GROUND + 8)
    lf = C.elements(r'^N4 / threshold / outward open leaf')[0]; jb = C.elements(r'^N4 / threshold / jamb')
    v['N4'] = dict(leaf=lf['P'][:, [0, 2]].round(3).tolist()[:0] or [lf['lo'][[0, 2]].round(3).tolist(), lf['hi'][[0, 2]].round(3).tolist()], jambs=[j['c'][[0, 2]].round(3).tolist() for j in jb])
    # leaf as a segment along its principal axis
    pts = lf['P'][:, [0, 2]]; c = pts.mean(0); u, s_, vt = np.linalg.svd(pts - c); ax = vt[0]; t = (pts - c) @ ax
    v['N4']['leafSeg'] = [(c + ax * t.min()).round(3).tolist(), (c + ax * t.max()).round(3).tolist()]
    sl = C.elements(r'Controlled consultation / sliding screen')[0]; v['slidingScreen'] = [[round(float(sl['c'][0]), 2), round(float(sl['P'][:, 2].min()), 2)], [round(float(sl['c'][0]), 2), round(float(sl['P'][:, 2].max()), 2)]]
    # sections: stepped A (right = X, up = Y); B (right = Z, up = Y)
    Pl, Tl, tml, ml, _ = source.load_glb(B1 / 'Landscape.glb'); matl = np.array([m['material'] for m in ml])
    Pc, Tc, kc, mc, _ = shoreline(); namec = np.array([m['trail'][1] for m in mc])
    s = D.SEC; out = {}
    for (PP, TT, kk, mm, labels) in ((P, T, tm, meta, mats), (Pl, Tl, tml, ml, np.array(['land'] * len(ml))), (Pc, Tc, kc, mc, namec)):
        for z, lo, hi in ((s['zA'], s['x0'], s['xs']), (s['zB'], s['xs'], s['x1'])):
            L, g = cut(PP, TT, kk, mm, [0, 0, z], [0, 0, 1], [1, 0, 0], [0, 1, 0])
            for (p, q2), gi in zip(L, g):
                if max(p[0], q2[0]) < lo or min(p[0], q2[0]) > hi: continue
                # trim to the step
                a, b = np.array(p), np.array(q2)
                if a[0] > b[0]: a, b = b, a
                if b[0] - a[0] > 1e-6:
                    if a[0] < lo: a = a + (b - a) * (lo - a[0]) / (b[0] - a[0])
                    if b[0] > hi: b = a + (b - a) * (hi - a[0]) / (b[0] - a[0])
                lab = str(labels[gi]); k = {'glass': 'glass', 'Water': 'water', 'Site': 'ground', 'Retaining Wall': 'ground', 'Roadways': 'ground', 'land': 'ground', 'Adjacent Buildings': None}.get(lab, CUTMAT.get(lab, None))
                if k: out.setdefault(k, []).append([round(float(a[0]), 3), round(float(a[1]), 3), round(float(b[0]), 3), round(float(b[1]), 3)])
    v['sectionA'] = out
    st = D.STAIR; L, g = cut(P, T, tm, meta, [st['x'], 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0])
    v['sectionB'] = segs(L, g, mats, CUTMAT, (st['z0'] - 1, st['z1'] + 1, st['y0'] - 1, st['y1'] + 1))
    # water level from context
    W = Pc[np.unique(Tc[namec[kc] == 'Water'])]; W = W[(W[:, 0] > 1300) & (W[:, 0] < 1600) & (W[:, 2] > -2150) & (W[:, 2] < -1850)]
    v['waterY'] = round(float(W[:, 1].max()), 2) if len(W) else None
    v['waterYs'] = sorted({round(float(y), 1) for y in W[:, 1]})[:12]
    # B2.1: individual treads (plan stair drawn from its geometry) and the waterfront edge at Section A2
    v['treads'] = sorted([[round(float(e['lo'][0]), 3), round(float(e['hi'][0]), 3), round(float(e['lo'][2]), 3), round(float(e['hi'][2]), 3), round(float(e['hi'][1]), 3)] for e in C.elements(r'^N072 / open stair / ash tread')], key=lambda t: t[4])
    v['stairParts'] = {k: [[round(float(e['lo'][0]), 3), round(float(e['hi'][0]), 3), round(float(e['lo'][2]), 3), round(float(e['hi'][2]), 3), round(float(e['lo'][1]), 3), round(float(e['hi'][1]), 3)] for e in C.elements(r'^N072 / open stair / ' + k)]
                       for k in ('stringer', 'handrail', 'top sill', 'post')}
    L, g = cut(Pc, Tc, kc, mc, [0, 0, s['zB']], [0, 0, 1], [1, 0, 0], [0, 1, 0]); wf = {}
    for (p, q2), gi in zip(L, g):
        if 1340 < max(p[0], q2[0]) and min(p[0], q2[0]) < 1400: wf.setdefault(str(namec[gi]), []).append([round(float(p[0]), 3), round(float(p[1]), 3), round(float(q2[0]), 3), round(float(q2[1]), 3)])

    wf['station']=profiles()[profiles()[:,0]==s['zB']][0].tolist()
    v['waterfrontA']=wf
    v['doors']=[]
    for tag,pattern,leaf,jamb in [('Restroom','^N-03 / washroom / support / ','inward door leaf','jamb'),('N4','^N4 / threshold / ','outward open leaf','jamb')]:
        pts=C.elements(pattern+leaf)[0]['P'][:,[0,2]]
        center=pts.mean(0)
        axis=np.linalg.svd(pts-center,full_matrices=False)[2][0]
        u=(pts-center)@axis;ends=center+np.outer([u.min(),u.max()],axis)
        jambs=np.array([e['c'][[0,2]] for e in C.elements(pattern+jamb)])
        i,j=np.unravel_index(np.argmin(np.linalg.norm(ends[:,None]-jambs,axis=2)),(2,2))
        v['doors'].append(dict(tag=tag,hinge=ends[i].tolist(),tip=ends[1-i].tolist(),opposite=jambs[1-j].tolist()))
    # Compare raw and corrected cross sections at the restroom and threshold.
    def near(data):
        return [seg for seg in data['cut'] if 1289 < seg[0] < 1303 and -2048 < seg[1] < -2025]
    baseline=json.loads((OUT.parent/'b2/Vectors.json').read_bytes())
    assert sorted(near(v['plan-ground']))==sorted(near(baseline['plan-ground']))
    print('B2 cuts matched',len(near(v['plan-ground'])),v['doors'])
    (OUT/'Vectors.json').write_text(json.dumps(v,separators=(',',':')))
if __name__=='__main__':run()
