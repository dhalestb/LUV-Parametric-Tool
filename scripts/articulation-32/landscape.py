"""Stage A / Production 3.2 - model the inter-cluster Stepped Amphitheater extension as geometry.

Writes into public/architectural-articulation/production-3.2/v1 only:
  Landscape.glb / Landscape.3dm   new landscape, drive and court on their own layers (world feet; GLB root in metres)
  Miami-site.glb                  Production 3.1 combined site with the earlier court deck replaced by this landscape
  Landscape.json                  source parameters, attachment boundaries, levels, areas and checks
Run: python -B scripts/articulation-32/landscape.py"""
import hashlib, json, struct, sys
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon, LineString, Point, box, mapping
from shapely.ops import unary_union
import design as D, mesh as M, source, glbio
from design import G, T1, T2, SITE, RISE, RUN, HALF, LEVEL, KTOP

OUT = source.OUT
MATS = {  # key: (GLB / Rhino material name, linear RGBA). Names shared with Production 3.1 where the material already exists.
    'walk': ('Textured paving', (0.63, 0.53, 0.35, 1)), 'tread': ('Precast tread', (0.48, 0.41, 0.32, 1)), 'limestone': ('Coral limestone', (0.72, 0.59, 0.38, 1)),
    'soil': ('Planting substrate', (0.17, 0.12, 0.07, 1)), 'groundcover': ('Low groundcover', (0.18, 0.30, 0.09, 1)), 'green': ('Coastal green', (0.10, 0.30, 0.08, 1)),
    'frond': ('Palm and understory foliage', (0.05, 0.20, 0.13, 1)), 'canopy': ('Raised canopy', (0.23, 0.34, 0.18, 1)), 'teak': ('Oiled teak', (0.40, 0.17, 0.06, 1)),
    'timber': ('Timber lining', (0.47, 0.25, 0.12, 1)), 'steel': ('Metal balustrade', (0.27, 0.31, 0.29, 1)), 'terrazzo': ('Honed shell terrazzo', (0.64, 0.56, 0.43, 1)),
    'court': ('Court paving', (0.50, 0.47, 0.41, 1)), 'drive': ('Fire lane paving', (0.11, 0.12, 0.13, 1)), 'crossing': ('Flush crossing paver', (0.66, 0.60, 0.48, 1)),
    'tactile': ('Detectable warning', (0.67, 0.42, 0.08, 1)), 'sidewalk': ('Street sidewalk', (0.42, 0.42, 0.41, 1)), 'water': ('Rain garden basin', (0.10, 0.19, 0.16, 1))}

class Model:
    def __init__(self): self.items = []
    def add(self, id, layer, material, mesh, role='landscape', **info):
        P, T = mesh
        if len(T): self.items.append(dict(id=id, layer=layer, material=material, role=role, P=np.asarray(P, float), T=np.asarray(T, np.int64), info=info))

def build_model(d):
    m = Model()
    R = d['regions']; names = {0: 'Court crossing +1.30', 1: 'Seat bank +2.26', 2: 'Terrace T1 +3.22', 3: 'Seat bank +4.18', 4: 'Upper terrace T2 +5.14'}
    pockets = unary_union([p['ring'] for p in d['pockets']]) if d['pockets'] else Polygon()
    cut = unary_union([d['planter'], pockets, d['tactile']])
    for k, g in R.items():
        g2 = g.difference(cut.union(d['vehicle']) if k == 0 else cut)
        for i, p in enumerate(M.polys(g2)):
            m.add(f'Stage A / {names[k]} / {i+1}', '70 Stage A terraces / ' + names[k], 'walk' if k in (0, 2, 4) else 'limestone', M.prism(p, SITE, LEVEL(k)), role='landscape deck', level=LEVEL(k), bank=k, area=p.area)
    for k, g in d['half'].items():
        for i, p in enumerate(M.polys(g)):
            m.add(f'Stage A / garden half riser k{k}-{i+1}', '71 Stage A steps and ramps', 'tread', M.prism(p, LEVEL(k) - .02, LEVEL(k) + HALF), role='landscape stair', level=LEVEL(k) + HALF)
    for l in d['lanes']:
        q = l['pts']; t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; n = np.c_[-t[:, 1], t[:, 0]] * l['width'] / 2
        m.add('Stage A / ' + l['id'], '71 Stage A steps and ramps', 'terrazzo', M.ribbon(q + n, q - n, l['y'], SITE), role='landscape ramp', slope=l['slope'])
    # street stair at the southern end of the upper terrace
    x0, z0s, x1, z1s = d['street_stair'].bounds
    for i in range(1, 8):
        m.add(f'Stage A / street stair tread {i}', '71 Stage A steps and ramps', 'tread', M.prism(box(x0, z1s - 1.75 * i, x1, z1s - 1.75 * (i - 1)), SITE, T2 - HALF * i), role='landscape stair')
    # seat edges
    for k, g in d['seats'].items():
        for i, p in enumerate(M.polys(g)):
            m.add(f'Stage A / timber seat edge k{k}-{i+1}', '73 Stage A seating and platforms', 'teak', M.prism(p, LEVEL(k) - .01, LEVEL(k) + .14), role='landscape seat')
    # street-side planter with hedge and palms
    rng = np.random.default_rng(32)
    trees = []
    for i, p in enumerate(M.polys(d['planter'])):
        inner = p.buffer(-.5)
        m.add(f'Stage A / street planter wall {i+1}', '72 Stage A planters', 'limestone', M.prism(p.difference(inner), SITE, T2 + 1.5), role='landscape planter')
        m.add(f'Stage A / street planter soil {i+1}', '72 Stage A planters', 'soil', M.prism(inner, SITE, T2 + 1.2), role='landscape planter')
        hedge = inner.buffer(-.45)
        if not hedge.is_empty: m.add(f'Stage A / street hedge {i+1}', '74 Stage A planting', 'green', M.prism(hedge, T2 + 1.2, T2 + 2.7), role='landscape planting')
    for a in np.arange(10, d['s'][-1] - 8, 26.0):
        j = int(np.searchsorted(d['s'], a)); c = d['Lp'][j] - d['left'][j] * 2.0
        if d['planter'].contains(Point(c)) and Point(c).distance(d['clear']) > 9: trees.append(('palm', c, T2 + 1.2, 13 + rng.uniform(-1.5, 2.5)))
    for p in d['pockets']:
        g = p['ring']; c = np.array(g.centroid.coords[0])
        if p['kind'] == 'garden':
            inner = g.buffer(-.5)
            m.add(f"Stage A / {p['id']} garden wall", '72 Stage A planters', 'limestone', M.prism(g.difference(inner), SITE, T1 + 1.5), role='landscape planter', template=p['template'])
            m.add(f"Stage A / {p['id']} garden soil", '72 Stage A planters', 'soil', M.prism(inner, SITE, T1 + 1.15), role='landscape planter')
            m.add(f"Stage A / {p['id']} groundcover", '74 Stage A planting', 'groundcover', M.prism(inner.buffer(-.3), T1 + 1.15, T1 + 1.45), role='landscape planting')
            trees.append(('palm', c, T1 + 1.15, 15 + rng.uniform(-1, 2)))
            for a in (0.5, 2.6, 4.4):
                q = c + 2.6 * np.array([np.cos(a), np.sin(a)])
                if inner.buffer(-1).contains(Point(q)): trees.append(('shrub', q, T1 + 1.3, 1.3))
        else:
            m.add(f"Stage A / {p['id']} gathering platform", '73 Stage A seating and platforms', 'timber', M.prism(g, SITE, T1 + HALF), role='landscape deck', template=p['template'])
            a, b = np.array(g.exterior.coords[0]), np.array(g.exterior.coords[1]); dd = (b - a) / np.linalg.norm(b - a); nn = np.array([-dd[1], dd[0]])
            if not g.contains(Point((a + b) / 2 + nn * 1.2)): nn = -nn
            m.add(f"Stage A / {p['id']} bench", '73 Stage A seating and platforms', 'teak', M.box_along(a + dd * 1.2 + nn * 1.3, b - dd * 1.2 + nn * 1.3, 1.5, T1 + HALF, T1 + HALF + 1.5), role='landscape seat')
    # court, street edge, drive
    xc = D.CURB(D.DRIVE_Z); xa = xc + D.APRON
    slope = lambda x, z: np.interp(x, [xc, xa], [D.STREET_Y(D.DRIVE_Z), G])
    veh = d['vehicle']; apron = d['apron']; crossings = unary_union([d['cross1'], d['cross2']])
    m.add('Stage A / street apron and side walks 8 percent', '80 Stage A vehicle access', 'drive', M.prism(veh.intersection(apron), SITE, slope), role='site drive')
    m.add('Stage A / apron side walks', '81 Stage A court and street edge', 'sidewalk', M.prism(apron.difference(veh), SITE, slope), role='site walk')
    m.add('Stage A / fire and service drive 26 ft', '80 Stage A vehicle access', 'drive', M.prism(d['drive'].difference(apron).difference(crossings), SITE, G), role='site drive')
    m.add('Stage A / hammerhead turnaround', '80 Stage A vehicle access', 'drive', M.prism(veh.difference(d['drive']).difference(apron).difference(d['bay']), SITE, G), role='site drive')
    m.add('Stage A / off-drive service bay', '80 Stage A vehicle access', 'drive', M.prism(d['bay'], SITE, G), role='site drive')
    m.add('Stage A / flush terrace crossing', '82 Stage A crossings', 'crossing', M.prism(d['cross1'], SITE, G), role='site crossing')
    m.add('Stage A / flush arrival crossing S4-N4', '82 Stage A crossings', 'crossing', M.prism(d['cross2'], SITE, G), role='site crossing')
    m.add('Stage A / detectable warning strips', '82 Stage A crossings', 'tactile', M.prism(d['tactile'], SITE, G + .02), role='site crossing')
    m.add('Stage A / street sidewalk', '81 Stage A court and street edge', 'sidewalk', M.prism(d['sidewalk'], SITE, lambda x, z: D.STREET_Y(z)), role='site walk')
    rain = unary_union(d['rain']) if d['rain'] else Polygon()
    existing = d.get('existing_exterior', Polygon())
    court = d['court0'].difference(unary_union([veh, apron, d['band'], rain, d['street_stair'], d['tactile'], existing]))
    court = unary_union(M.polys(court, amin=30))
    m.add('Stage A / shared court ground', '81 Stage A court and street edge', 'court', M.prism(court, SITE, G), role='site court', area=court.area)
    for i, g in enumerate(d['rain']):
        inner = g.buffer(-.6)
        m.add(f'Stage A / rain garden {i+1} kerb', '75 Stage A rain gardens', 'limestone', M.prism(g.difference(inner), SITE, G + .5), role='landscape planter')
        m.add(f'Stage A / rain garden {i+1} basin', '75 Stage A rain gardens', 'water', M.prism(inner, SITE, G - .45), role='landscape planter')
        m.add(f'Stage A / rain garden {i+1} planting', '74 Stage A planting', 'groundcover', M.prism(inner.buffer(-1.2), G - .45, G - .1), role='landscape planting')
        c = np.array(g.centroid.coords[0]); trees.append(('canopy', c, G - .45, 17 + rng.uniform(-2, 3)))
        for a in (1.0, 3.3, 5.2):
            q = c + (2.5 + rng.uniform(0, 2)) * np.array([np.cos(a), np.sin(a)])
            if inner.buffer(-1.6).contains(Point(q)): trees.append(('shrub', q, G - .2, 1.6))
    # bollards beside both flush crossings, outside the clear width and its shy zone
    for name, c in (('terrace', d['cross1']), ('arrival', d['cross2'])):
        for zb in (D.DRIVE_Z - D.DRIVE_W / 2 - D.SHY - .6, D.DRIVE_Z + D.DRIVE_W / 2 + D.SHY + .6):
            edge = c.buffer(D.SHY + 1, join_style=2).intersection(LineString([(c.bounds[0] - 8, zb), (c.bounds[2] + 8, zb)]))
            if edge.is_empty: continue
            xs = np.arange(edge.bounds[0] + .6, edge.bounds[2], 5.0)
            m.add(f'Stage A / {name} crossing bollards z {zb:.1f}', '83 Stage A bollards', 'steel', M.merge([M.cylinder(x, zb, G, G + 3.0, .3) for x in xs]), role='site furniture', count=len(xs))
    tr, fr, cn, sh = [], [], [], []
    for i, (kind, c, y, h) in enumerate(trees):
        if kind == 'palm':
            a, b = M.palm(c[0], y, c[1], h, seed=100 + i); tr.append(a); fr.append(b)
        elif kind == 'canopy':
            tr.append(M.cylinder(c[0], c[1], y, y + h * .55, .6, .4, 7)); cn.append(M.blob(c[0], y + h * .72, c[1], h * .42, h * .3, h * .42, seed=i, n=9, m=6))
        else:
            sh.append(M.blob(c[0], y + h * .7, c[1], h, h * .8, h, seed=i, n=7, m=4))
    m.add('Stage A / trunks', '74 Stage A planting', 'timber', M.merge(tr), role='landscape planting', count=len(tr))
    m.add('Stage A / palm fronds', '74 Stage A planting', 'frond', M.merge(fr), role='landscape planting')
    m.add('Stage A / court canopy trees', '74 Stage A planting', 'canopy', M.merge(cn), role='landscape planting')
    m.add('Stage A / shrubs', '74 Stage A planting', 'green', M.merge(sh), role='landscape planting')
    d['trees'] = trees
    return m

# ------------------------------------------------------------------ export
def groups(model):
    g = {}
    for it in model.items: g.setdefault((it['layer'], it['material'], it['role']), []).append(it)
    return g

def glb_nodes(model, js, binparts, offset):
    """Append the model to a glTF JSON as one node per layer/material. Returns node indices."""
    matidx = {}
    for i, mm in enumerate(js.setdefault('materials', [])): matidx.setdefault(mm.get('name'), i)
    nodes = []
    for (layer, mat, role), items in groups(model).items():
        P = np.vstack([it['P'] for it in items]).astype(np.float32)
        T, n, elements = [], 0, []
        tcount = 0
        for it in items:
            T.append(it['T'] + n); n += len(it['P']); elements.append([it['id'], tcount * 3, len(it['T']) * 3]); tcount += len(it['T'])
        T = np.vstack(T).astype(np.uint32)
        name, col = MATS[mat]
        if name not in matidx:
            js['materials'].append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': list(col), 'metallicFactor': 0, 'roughnessFactor': .85}, 'doubleSided': mat in ('frond',)})
            matidx[name] = len(js['materials']) - 1
        acc = []
        for arr, target, typ, ct in ((P, 34962, 'VEC3', 5126), (T.reshape(-1), 34963, 'SCALAR', 5125)):
            raw = arr.tobytes(); pad = (-len(raw)) % 4
            js['bufferViews'].append({'buffer': 0, 'byteOffset': offset[0], 'byteLength': len(raw), 'target': target})
            a = {'bufferView': len(js['bufferViews']) - 1, 'componentType': ct, 'count': int(arr.size // (3 if typ == 'VEC3' else 1)), 'type': typ}
            if typ == 'VEC3': a['min'] = [float(v) for v in P.min(0)]; a['max'] = [float(v) for v in P.max(0)]
            js['accessors'].append(a); acc.append(len(js['accessors']) - 1)
            binparts.append(raw + b'\0' * pad); offset[0] += len(raw) + pad
        js['meshes'].append({'name': layer, 'primitives': [{'attributes': {'POSITION': acc[0]}, 'indices': acc[1], 'material': matidx[name]}]})
        js['nodes'].append({'name': 'Exchange landscape / ' + layer.split(' ', 1)[1], 'mesh': len(js['meshes']) - 1,
                            'extras': {'space': 'Exchange landscape', 'role': role, 'material': mat, 'layer': layer, 'elements': elements}})
        nodes.append(len(js['nodes']) - 1)
    return nodes

def write_glb(path, js, binparts):
    binblob = b''.join(binparts); js['buffers'] = [{'byteLength': len(binblob)}]
    jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * ((-len(jb)) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(jb) + 8 + len(binblob)))
        f.write(struct.pack('<II', len(jb), 0x4E4F534A)); f.write(jb)
        f.write(struct.pack('<II', len(binblob), 0x004E4942)); f.write(binblob)
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()

EXTRAS = {'generator': 'The Interface / Production 3.2 Stage A', 'parent': 'Production 3.1 fa874e0e2177f9966d1b58fc26baa672338703d1', 'units': 'world feet / GLB metres'}

def export_glb(model):
    js = {'asset': {'version': '2.0', 'generator': EXTRAS['generator']}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'Exchange landscape', 'scale': [.3048] * 3, 'extras': EXTRAS, 'children': []}],
          'meshes': [], 'materials': [], 'bufferViews': [], 'accessors': []}
    parts, off = [], [0]
    js['nodes'][0]['children'] = glb_nodes(model, js, parts, off)
    return write_glb(OUT / 'Landscape.glb', js, parts)

def export_site(model):
    """Production 3.1 combined site + Stage A landscape. The earlier court deck nodes are left out of the scene."""
    js, b = glbio.read(source.V31 / 'Miami-site.glb')
    campus = js['scenes'][js.get('scene', 0)]['nodes'][0]
    old = [c for c in js['nodes'][campus]['children'] if (js['nodes'][c].get('extras', {}).get('space') or '') == 'Exchange court']
    js['nodes'][campus]['children'] = [c for c in js['nodes'][campus]['children'] if c not in old]
    parts, off = [bytes(b)], [len(b)]
    if off[0] % 4: parts.append(b'\0' * ((-off[0]) % 4)); off[0] += (-off[0]) % 4
    new = glb_nodes(model, js, parts, off)
    js['nodes'].append({'name': 'Exchange landscape / Production 3.2 Stage A', 'extras': EXTRAS, 'children': new})
    js['nodes'][campus]['children'].append(len(js['nodes']) - 1)
    js['asset']['generator'] = EXTRAS['generator']
    return write_glb(OUT / 'Miami-site.glb', js, parts), [js['nodes'][c].get('name') for c in old]

def export_3dm(model):
    import rhino3dm as rh
    doc = rh.File3dm(); doc.Settings.ModelUnitSystem = rh.UnitSystem.Feet
    mats, layers = {}, {}
    col = lambda c: tuple(int(round(255 * (v ** (1 / 2.2)))) for v in c[:3]) + (255,)
    for key, (name, c) in MATS.items():
        mt = rh.Material(); mt.Name = name; mt.DiffuseColor = col(c); doc.Materials.Add(mt); mats[key] = len(doc.Materials) - 1
    count = 0
    for (layer, mat, role), items in groups(model).items():
        if layer not in layers:
            ly = rh.Layer(); ly.Name = layer; ly.Color = col(MATS[mat][1]); doc.Layers.Add(ly); layers[layer] = len(doc.Layers) - 1
        for it in items:
            me = rh.Mesh()
            for x, y, z in it['P']: me.Vertices.Add(float(x), float(-z), float(y))      # Rhino: X, -Z, Y in feet, Z up
            for a, b_, c in it['T']: me.Faces.AddFace(int(a), int(b_), int(c))
            me.Normals.ComputeNormals(); me.Compact()
            at = rh.ObjectAttributes(); at.Name = it['id']; at.LayerIndex = layers[layer]; at.MaterialIndex = mats[mat]; at.MaterialSource = rh.ObjectMaterialSource.MaterialFromObject
            for k, v in {'source': it['id'], 'role': role, 'material': mat, 'production': '3.2 Stage A', **{k: str(v) for k, v in it['info'].items()}}.items(): at.SetUserString(k, str(v))
            doc.Objects.AddMesh(me, at); count += 1
    doc.Write(str(OUT / 'Landscape.3dm'), 7)
    return count

def existing_exterior(d):
    """Plan footprint of Production 3.1 elements that already stand outside the two polygons (door landings and paths)."""
    out = []
    for name, rec in (('Southern', d['S']), ('Northern', d['N'])):
        P, T, tm, meta, mats = source.building(name)
        c = P[T].mean(1); sel = np.nonzero((c[:, 2] > -2310) & (c[:, 2] < -2030) & (c[:, 0] > 1050) & (c[:, 0] < 1350) & (c[:, 1] < 12))[0]
        zone = rec['zone'].buffer(.3)
        for i in sel:
            if zone.contains(Point(c[i, 0], c[i, 2])): continue
            t = Polygon(P[T[i]][:, [0, 2]])
            if t.area > 1e-4: out.append(t.buffer(.02))
    return unary_union(out).buffer(.15) if out else Polygon()

def ring(g):
    return [[[round(x, 3), round(z, 3)] for x, z in p.exterior.coords] for p in M.polys(g, simplify=.03)]

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    d = D.build()
    d['existing_exterior'] = existing_exterior(d)
    model = build_model(d)
    sha = export_glb(model)
    site_sha, replaced = export_site(model)
    n3dm = export_3dm(model)
    P = np.vstack([it['P'] for it in model.items]); tris = sum(len(it['T']) for it in model.items)
    # ---- checks ------------------------------------------------------------------------------------
    checks = {}
    env = d['drive'].buffer(D.SHY - .05, join_style=2)
    bad, offenders = 0, {}
    surf = lambda x: float(np.interp(x, [D.CURB(D.DRIVE_Z), D.CURB(D.DRIVE_Z) + D.APRON], [D.STREET_Y(D.DRIVE_Z), G]))
    for it in model.items:
        if it['role'] in ('site drive', 'site crossing'): continue
        n = sum(1 for x, y, z in it['P'] if surf(x) + .08 < y < surf(x) + D.CLEAR_H and env.contains(Point(x, z)))
        if n: bad += n; offenders[it['id']] = n
    checks['vehicleEnvelope'] = dict(clearWidthFt=D.DRIVE_W, shyFt=D.SHY, clearHeightFt=D.CLEAR_H, raisedVerticesInside=bad, offenders=offenders)
    closed = sum(1 for it in model.items if abs(M.volume(it['P'], it['T'])) > 1e-6); neg = [it['id'] for it in model.items if M.volume(it['P'], it['T']) < -1e-6]
    checks['solids'] = dict(objects=len(model.items), triangles=int(tris), negativeVolume=neg[:8])
    zones = d['zones']
    contact = d['band'].boundary.intersection(zones.boundary.buffer(.05))
    onVW = contact.intersection(unary_union([d['AS'].buffer(.3), d['AN'].buffer(.3)]))
    checks['contact'] = dict(totalFt=round(contact.length, 2), onSteppedAmphitheaterFt=round(onVW.length, 2), southFt=round(contact.intersection(d['AS'].buffer(.3)).length, 2), northFt=round(contact.intersection(d['AN'].buffer(.3)).length, 2),
                             insidePolygonsFt2=round(d['band'].intersection(zones).area, 3))
    def flush(runs_, seg):
        res = []
        for r in runs_:
            line = r['line']; best = {}
            for k, g in d['regions'].items():
                L = line.intersection(g.buffer(.25)).length
                if L > .5: best[k] = round(L, 1)
            res.append(dict(fromFt=round(r['a'], 1), toFt=round(r['b'], 1), developedBank=r['k'], developedLevelFt=round(LEVEL(r['k']), 3), extensionBanksFt=best, flushFt=best.get(r['k'], 0.0)))
        return res
    fS, fN = flush(d['runsS'], d['AS']), flush(d['runsN'], d['AN'])
    checks['flush'] = dict(southFt=round(sum(r['flushFt'] for r in fS), 1), northFt=round(sum(r['flushFt'] for r in fN), 1))
    # walk profile: level along the primary walking line and largest single riser on it
    W = d['walk']; prof = []
    lane = unary_union([l['foot'] for l in d['lanes']])
    for a in np.arange(0, W.length, .25):
        p = W.interpolate(a); y = None
        for k, g in d['half'].items():
            if g.contains(p): y = LEVEL(k) + HALF
        if y is None:
            for k, g in d['regions'].items():
                if g.buffer(1e-6).contains(p): y = LEVEL(k)
        if y is None and d['cross1'].buffer(D.SHY + .1).contains(p): y = G
        if y is not None: prof.append((float(a), float(y)))
    ys = np.array([y for a, y in prof]); steps = np.abs(np.diff(ys))
    checks['walk'] = dict(lengthFt=round(W.length, 1), sampled=len(prof), maxRiserFt=round(float(steps.max()), 3), risers=int((steps > .01).sum()), minFt=round(float(ys.min()), 3), maxFt=round(float(ys.max()), 3))
    areas = {k: round(g.area, 1) for k, g in d['regions'].items()}
    rec = dict(
        generator=EXTRAS['generator'], parent=EXTRAS['parent'], units='world feet, X/Z plan, Y up',
        source={n: {**r['params'], 'savedCluster': r['saved']['id'], 'sharedBoundaryFt': {k: round(v, 1) for k, v in r['sharedWith'].items()},
                    'territory': ring(r['territory']), 'stages': ring(r['stage']),
                    'perimeterSegments': [dict(lengthFt=round(s.length, 2), points=[[round(x, 2), round(z, 2)] for x, z in s.coords]) for s in r['perimeter']]} for n, r in (('Southern', d['S']), ('Northern', d['N']))},
        attachment=dict(Southern=dict(lengthFt=round(d['AS'].length, 2), points=[[round(x, 2), round(z, 2)] for x, z in d['AS'].coords], developed=fS, samples=[[round(a, 1), round(y, 2), k] for a, y, k in d['levelsS']]),
                        Northern=dict(lengthFt=round(d['AN'].length, 2), points=[[round(x, 2), round(z, 2)] for x, z in d['AN'].coords], developed=fN, samples=[[round(a, 1), round(y, 2), k] for a, y, k in d['levelsN']])),
        rule=dict(bankRiseFt=RISE, bankTreadFt=RUN, halfRiserFt=HALF, levelsFt={f'k{k}': round(LEVEL(k), 3) for k in range(KTOP + 1)}, courtFt=round(G, 3), developedPrincipalFt=[T1, T2, D.T3, D.T4],
                  t1LandingAtPlazaFt=D.W1_PLAZA, t1TerraceFt=D.W1_EAST, t1BayAtBuildingFt=D.W2),
        strip=dict(areaFt2=round(d['band'].area, 1), centrelineFt=round(float(d['s'][-1]), 1), minRadiusFt=round(float(1 / d['curv'].max()), 1), crossingStationFt=round(float(d['s'][d['ic']]), 1),
                   centreline=[[round(x, 2), round(z, 2)] for x, z in d['pts'][::6]], outline=ring(d['band']), areasFt2={f'k{k}': v for k, v in areas.items()},
                   regions={f'k{k}': ring(g) for k, g in d['regions'].items()}, walk=[[round(x, 2), round(z, 2)] for x, z in np.array(d['walk'].coords)[::6]],
                   halfRisersFt2=round(sum(g.area for g in d['half'].values()), 1), seatEdgesFt2=round(sum(g.area for g in d['seats'].values()), 1), planterFt2=round(d['planter'].area, 1),
                   pockets=[dict(id=p['id'], kind=p['kind'], template=p['template'], areaFt2=round(p['ring'].area, 1), ring=ring(p['ring'])[0]) for p in d['pockets']],
                   ramps=[dict(id=l['id'], slope=l['slope'], widthFt=l['width'], runs=l['runs'], landing=l['landing'], points=[[round(x, 2), round(z, 2)] for x, z in l['pts'][::8]]) for l in d['lanes']]),
        vehicle=dict(axisZ=D.DRIVE_Z, clearWidthFt=D.DRIVE_W, clearHeightFt=D.CLEAR_H, shyFt=D.SHY, kerbX=round(D.CURB(D.DRIVE_Z), 2), endX=D.DRIVE_X1, lengthFt=round(D.DRIVE_X1 - D.CURB(D.DRIVE_Z), 1),
                     apron=dict(lengthFt=D.APRON, fromFt=round(D.STREET_Y(D.DRIVE_Z), 2), toFt=round(G, 3), gradePercent=round(100 * (D.STREET_Y(D.DRIVE_Z) - G) / D.APRON, 1)),
                     turnaround=dict(type='hammerhead', overallFt=2 * D.HEAD_HALF, legWidthFt=D.HEAD_X[1] - D.HEAD_X[0], cornerRadiusFt=D.RADIUS, x=list(D.HEAD_X)),
                     serviceBay=dict(x=[D.BAY['x0'], D.BAY['x1']], widthFt=D.BAY['w'], side='south'), outline=ring(d['vehicle']), clear=ring(d['clear']),
                     crossings=[dict(id='terrace crossing', ring=ring(d['cross1'])[0], lengthAcrossDriveFt=D.DRIVE_W), dict(id='arrival crossing S4-N4', ring=ring(d['cross2'])[0])],
                     status='Schematic geometry. Fire department access, apparatus turning, grades, loading and overhead clearance are not verified.'),
        court=dict(levelFt=round(G, 3), rainGardens=[ring(g)[0] for g in d['rain']], sidewalk=ring(d['sidewalk']), streetLevelFt=[round(D.STREET_Y(-2300), 2), round(D.STREET_Y(-2040), 2)]),
        replaced=replaced, checks=checks,
        files={'Landscape.glb': sha, 'Miami-site.glb': site_sha, 'Landscape.3dm': hashlib.sha256(open(OUT / 'Landscape.3dm', 'rb').read()).hexdigest()},
        layers=sorted({it['layer'] for it in model.items}), objects3dm=n3dm, bounds=dict(min=[round(float(v), 2) for v in P.min(0)], max=[round(float(v), 2) for v in P.max(0)]))
    json.dump(rec, open(OUT / 'Landscape.json', 'w'), indent=1)
    print(json.dumps({'objects': len(model.items), 'triangles': int(tris), 'areas': areas, 'checks': checks, 'replaced': replaced}, indent=1)[:2500])
    return d, model

if __name__ == '__main__':
    main()
