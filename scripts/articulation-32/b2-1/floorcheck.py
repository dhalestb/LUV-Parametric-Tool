"""Floor integrity check, required for every architectural study drawing (B2.1 onward).
For each occupied room footprint inside a study window it reports:
  1. finish coverage: footprint area not covered by an interior floor finish at the finish level (exposed parent slab);
  2. foreign surfaces: exterior or analysis materials (paving, planting, route markers) lying on the occupied floor;
  3. coplanar overlaps: two different elements whose upward faces share a level and overlap in plan (z-fighting, duplicated floors).
  4. protrusions: surfaces of other elements standing 0.005-0.05 ft above a finish (they show through it as patches).
A study passes when 2 and 3 are zero and every gap in 1 is either a void, a stair footprint or a documented material transition.
  python -B floorcheck.py        (writes Floor-integrity.json for the saved and the corrected N072 model)"""
import json, re
import numpy as np
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
import model as Mo
from model import GROUND, MEZZ, OUT, V31

FINISH = {'terrazzo', 'ash'}; FOREIGN = {'walk', 'soil', 'groundcover', 'tread', 'sand', 'clay', 'frond'}

def faces(P, T, tm, meta, y, tol):
    c = P[T]; n = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]); nl = np.linalg.norm(n, axis=1)
    up = (n[:, 1] / np.maximum(nl, 1e-9)) > .9; ym = c[:, :, 1].mean(1); sel = np.nonzero(up & (np.abs(ym - y) < tol))[0]
    out = {}
    for i in sel:
        m = meta[tm[i]]; idx = np.nonzero(tm == tm[i])[0]; k = int(np.searchsorted(idx, i)) * 3
        name = next((nm for nm, s, cn in m['elements'] if s <= k < s + cn), m['name'])
        out.setdefault((re.sub(r'\s*\d+$', '', name), m['material'], round(float(ym[i]), 3)), []).append(Polygon(c[i][:, [0, 2]]))
    return {k: unary_union([p.buffer(.002) for p in v if p.area > 1e-6]).buffer(-.002) for k, v in out.items()}

def check(model, rooms, window, label):
    P, T, tm, meta, _ = model; W = box(window[0], window[2], window[1], window[3]); res = dict(model=label, rooms=[])
    reg = {r['id']: r for r in json.loads((V31 / 'N072.json').read_bytes())['regions']}
    for rid, level in rooms:
        fp = reg[rid]['footprint']; rings = fp if isinstance(fp[0][0], list) else [fp]
        R = unary_union([Polygon(r) for r in rings if len(r) > 2]).buffer(0).intersection(W)
        F = faces(P, T, tm, meta, level + .03, .25)
        fin = unary_union([g for (n, m, y), g in F.items() if (m in FINISH and abs(y - (level + .03)) < .02) or re.search(r'open stair / top sill|threshold / sill', n)]) if F else Polygon()   # stair-head and door sills count as floor
        gap = R.difference(fin).buffer(-.05).buffer(.05)
        foreign = [dict(element=n, material=m, levelFt=y, areaFt2=round(g.intersection(R).area, 1)) for (n, m, y), g in F.items() if m in FOREIGN and g.intersection(R).area > .5]
        overl = []
        keys = list(F)
        for i in range(len(keys)):
            for j in range(i + 1, len(keys)):
                a, b = keys[i], keys[j]
                if abs(a[2] - b[2]) < .006 and a[0] != b[0]:
                    o = F[a].intersection(F[b]).intersection(R).area
                    if o > .5: overl.append(dict(a=a[0], b=b[0], levelFt=a[2], areaFt2=round(o, 1)))
        Fp = faces(P, T, tm, meta, level + .05, .03)       # 4. protrusions: other surfaces standing just above the finish
        prot = [dict(element=n, material=m, levelFt=y, areaFt2=round(g.intersection(fin).intersection(R).area, 1)) for (n, m, y), g in Fp.items()
                if level + .035 < y < level + .08 and m not in FINISH and not re.search(r'sill|threshold|base|plinth|foot', n) and g.intersection(fin).intersection(R).area > .2]
        res['rooms'].append(dict(room=rid, protrusions=prot, levelFt=level, footprintFt2=round(R.area, 1), finishGapFt2=round(gap.area, 1),
                                 gaps=[dict(areaFt2=round(g.area, 1), bounds=[round(v, 1) for v in g.bounds], void=not any(v.intersection(g).area > .5 for (n_, m_, y_), v in F.items() if m_ in FINISH | FOREIGN | {'retained'})) for g in getattr(gap, 'geoms', [gap]) if g.area > 1],
                                 foreignSurfaces=foreign, coplanarOverlaps=overl))
    return res

if __name__ == '__main__':
    x0, z0, x1, z1 = Mo.RECT; win = (x0, x1, z0, z1); rooms = [('N-02', GROUND), ('N-03', GROUND), ('N-05', MEZZ)]
    out = dict(window=win, rule=__doc__.split('\n')[1:5], saved=check(Mo.northern(False), rooms, win, 'Production 3.1 Northern.glb as saved'),
               corrected=check(Mo.northern(True), rooms, win, 'with the B2.1 corrections'), corrections=Mo._cache['log'], definitions=Mo.CORRECTIONS)
    OUT.mkdir(parents=True, exist_ok=True); (OUT / 'Floor-integrity.json').write_text(json.dumps(out, indent=1))
    for k in ('saved', 'corrected'):
        for r in out[k]['rooms']: print(k, r['room'], 'gap', r['finishGapFt2'], [(g['bounds'], 'void' if g['void'] else 'EXPOSED SLAB') for g in r['gaps']], 'foreign', [(f['element'][-40:], f['areaFt2']) for f in r['foreignSurfaces']], 'overlap', [(o['a'][-30:], o['b'][-30:], o['areaFt2']) for o in r['coplanarOverlaps']], 'protrude', [(p['element'][-30:], p['levelFt'], p['areaFt2']) for p in r['protrusions']])
