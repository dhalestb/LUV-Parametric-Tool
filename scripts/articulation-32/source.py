"""Stage A / Production 3.2 - recover the saved Stepped Amphitheater source and the Production 3.1 developed state.
Read-only on public/approved-miami-clusters and production-3.1. World feet, X/Z plan, Y up."""
import gzip, json, os, pickle, tempfile
from pathlib import Path
import numpy as np
try:
    from shapely.geometry import Polygon, Point, LineString
    from shapely.ops import unary_union, linemerge
except ModuleNotFoundError:
    pass  # GLB inspection needs only numpy
import glbio

ROOT = Path(__file__).resolve().parents[2]
V31 = ROOT / 'public/architectural-articulation/production-3.1/v1'
OUT = ROOT / 'public/architectural-articulation/production-3.2/v1'
SAVED = {'Northern': '5012c4a1', 'Southern': '9071c4ff'}
CACHE = Path(tempfile.gettempdir()) / 'interface-stage-a'
CACHE.mkdir(exist_ok=True)

def poly(r):
    p = Polygon(r)
    return p if p.is_valid else p.buffer(0)

def U(rings):
    return unary_union([poly(r) for r in rings if len(r) >= 3])

def mat4(n):
    if 'matrix' in n:
        return np.array(n['matrix'], float).reshape(4, 4).T
    M = np.eye(4)
    if 'scale' in n:
        M = M @ np.diag(list(n['scale']) + [1])
    if 'rotation' in n:
        x, y, z, w = n['rotation']
        R = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
        R4 = np.eye(4); R4[:3, :3] = R; M = R4 @ M
    if 'translation' in n:
        T = np.eye(4); T[:3, 3] = n['translation']; M = T @ M
    return M

def load_glb(path, only=None, skip=None):
    """Flatten a GLB to world feet. Returns P, T, tm (triangle -> group), meta, materials."""
    js, b = glbio.read(path)
    P, T, meta = [], [], []
    mats = [(m.get('name'), m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [.8, .8, .8, 1])) for m in js.get('materials', [])]
    off = [0, 0]
    def walk(i, M, trail):
        n = js['nodes'][i]; M2 = M @ mat4(n); trail = trail + [n.get('name') or '']
        if only and len(trail) == 2 and not only(trail): return
        if skip and skip(trail, n): return
        if 'mesh' in n:
            for p in js['meshes'][n['mesh']]['primitives']:
                if p.get('mode', 4) != 4: continue
                pos = glbio.acc(js, b, p['attributes']['POSITION']).astype(np.float64)
                pos = (pos @ M2[:3, :3].T + M2[:3, 3]) / 0.3048
                idx = glbio.acc(js, b, p['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in p else np.arange(len(pos)).reshape(-1, 3)
                e = n.get('extras', {})
                meta.append(dict(name=n.get('name', ''), trail=trail, space=e.get('space'), role=e.get('role'), material=e.get('material'),
                                 gmat=p.get('material'), t0=off[1], nt=len(idx), elements=e.get('elements')))
                P.append(pos); T.append(idx + off[0]); off[0] += len(pos); off[1] += len(idx)
        for c in n.get('children', []): walk(c, M2, trail)
    for r in js['scenes'][js.get('scene', 0)]['nodes']: walk(r, np.eye(4), [])
    P = np.vstack(P); T = np.vstack(T)
    tm = np.concatenate([np.full(m['nt'], k, np.int32) for k, m in enumerate(meta)])
    return P, T, tm, meta, mats

def building(name):
    """Production 3.1 developed building mesh, cached outside the repository."""
    f = CACHE / (name + '.pkl')
    src = V31 / (name + '.glb')
    if f.exists() and f.stat().st_mtime > src.stat().st_mtime:
        return pickle.load(open(f, 'rb'))
    d = load_glb(src)
    pickle.dump(d, open(f, 'wb'), protocol=4)
    return d

def context():
    f = CACHE / 'context.pkl'
    src = V31 / 'Miami-site.glb'
    if f.exists() and f.stat().st_mtime > src.stat().st_mtime:
        return pickle.load(open(f, 'rb'))
    d = load_glb(src, only=lambda trail: trail[0] == 'Miami waterfront context')
    pickle.dump(d, open(f, 'wb'), protocol=4)
    return d

def saved(name):
    """Saved cluster record: Stepped Amphitheater (rule id vertical-walls) layers, components and letters."""
    f = CACHE / ('saved-' + name + '.pkl')
    src = ROOT / 'public/approved-miami-clusters' / (SAVED[name] + '.json.gz')
    if f.exists() and f.stat().st_mtime > src.stat().st_mtime:
        return pickle.load(open(f, 'rb'))
    d = json.load(gzip.open(src))
    A = d['design']['architecture']
    out = dict(id=d['reference']['id'], datum=d['orientation']['parameters']['datum'],
               member=[m for m in A['provenance']['members'] if m['typology'] == 'vertical-walls'][0],
               members=[dict(typology=m['typology'], name=m['name'], area=m['territoryAreaFeet2'], height=m.get('heightFeet')) for m in A['provenance']['members']],
               heightRegions=[{k: v for k, v in h.items() if not isinstance(v, (list, dict))} for h in A['provenance']['heightRegions']],
               layers=[l for l in A['planLayers'] if l['typology'] == 'vertical-walls'],
               components=[c for c in A['components'] if c['id'].startswith('vertical-walls/')],
               letters=[c for c in d['orientation']['components'] if c['id'].startswith('vertical-walls/')])
    pickle.dump(out, open(f, 'wb'), protocol=4)
    return out

def recover(name):
    """Territory, stages, banks, perimeter (attachment-capable) segments and verified formation parameters."""
    s = saved(name)
    rec = json.load(open(V31 / (name + '.json')))
    org = json.load(open(V31 / (name + '-organization.json')))
    zone = poly(rec['polygon'])
    lay = {l['name']: l for l in s['layers']}
    bands = [b for b in ('street', 'intermediate', 'water') if b + '/level-1/amphitheater floor' in lay]
    parts = {b: U(lay[b + '/level-1/amphitheater floor']['contours']) for b in bands}
    terr = unary_union(list(parts.values()))
    stage = unary_union([U(lay[b + '/level-1/performance platforms']['contours']) for b in bands])
    banks = {}
    for b in bands:
        for i in range(1, 9):
            k = f'{b}/level-1/seating terrace {i}'
            if k in lay: banks[(b, i)] = (U(lay[k]['contours']), lay[k]['top'])
    tops = sorted({round(l['top'], 4) for l in s['layers']})
    rises = np.diff(tops)
    # measured tread: distance from the inner edge of bank i to the stage outline should be i * run
    runs = []
    for (b, i), (g, top) in banks.items():
        st = U(lay[b + '/level-1/performance platforms']['contours'])
        inner = g.boundary.difference(parts[b].boundary.buffer(0.05))
        if inner.is_empty: continue
        pts = [inner.interpolate(t, normalized=True) for t in np.linspace(0, 1, 200)]
        d = np.array([st.distance(p) for p in pts])
        runs.append(float(np.median(d)) / i)
    per = terr.boundary.intersection(zone.boundary.buffer(0.08))
    per = linemerge(per) if per.geom_type != 'LineString' else per
    segs = [g for g in getattr(per, 'geoms', [per]) if g.length > 1]
    other = {}
    for f in org['features']:
        if f['id'] == 'vertical-walls' or len(f['rings']) > 4: continue
        other[f['id']] = float(terr.boundary.intersection(U(f['rings']).buffer(0.3)).length)
    params = dict(ruleId='vertical-walls', name=s['member']['name'], sourceLetters=len(s['letters']),
                  letterCounts={k: sum(1 for l in s['letters'] if l['letter'] == k) for k in 'LUV'},
                  nominalLetterFeet=sorted({l['nominalSizeFeet'] for l in s['letters']}),
                  platformThicknessFeet=tops[0], bankRiseFeet=float(np.round(np.median(rises), 4)), bankRiseRule='min(1.5, 0.12 x nominal letter size)',
                  measuredTreadFeet=float(np.round(np.median(runs), 3)), banks=max(i for (_, i) in banks), topAboveDatumFeet=tops[-1],
                  datumFeet=s['datum'], worldTopsFeet=[round(t + s['datum'], 3) for t in tops],
                  territoryFt2=float(terr.area), allocatedPercent=s['member']['allocatedPercent'],
                  formationDimensions=s['member'].get('formationDimensions'), heightBands=s['heightRegions'])
    return dict(name=name, saved=s, record=rec, organization=org, zone=zone, territory=terr, parts=parts, stage=stage, banks=banks,
                perimeter=segs, sharedWith=other, params=params, datum=s['datum'])
