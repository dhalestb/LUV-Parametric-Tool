"""Stage A / Production 3.2 - Preview record, index page and verification. Run last.
Review.json lets the existing Architectural Articulation Preview open the Production 3.1 buildings with the new landscape."""
import gzip, hashlib, html, json, re, sys
from pathlib import Path
import numpy as np
from PIL import Image
import design as D, source

OUT, V31, ROOT = source.OUT, source.V31, source.ROOT
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()

def review(ill):
    r = json.load(open(V31 / 'Review.json'))
    r['version'] = '3.2-stage-a'; r['parent'] = 'Production 3.1 / fa874e0e2177f9966d1b58fc26baa672338703d1'
    r['site'] = {'shared': {'file': '../../production-3.2/v1/Landscape.glb', 'sha256': sha(OUT / 'Landscape.glb'), 'previous': r['site']['shared']}}
    files = [{'file': 'Stage-A.pdf', 'caption': 'Stage A review sheets A01 to A10 (PDF, 22 x 11 in)'}, {'file': 'Report.html', 'caption': 'Stage A index: models, illustrations, checks'}]
    for k, v in ill.items(): files.append({'file': v['file'], 'caption': k[:3].strip('-') + ' · ' + v.get('title', k) + ' (PNG %d x %d)' % tuple(v['px'])})
    r['files'] = files
    r['combined'] = {'file': 'Miami-site.glb', 'sha256': sha(OUT / 'Miami-site.glb')}
    json.dump(r, open(OUT / 'Review.json', 'w'), indent=1)
    return r

def verify(ill):
    rec = json.load(open(OUT / 'Landscape.json')); v = {}
    # 1 protected inputs and Production 3.1 are untouched
    ts = (ROOT / 'src/components/polygonExperiment/approvedMiamiClusters.ts').read_text(encoding='utf-8')
    approved = dict(re.findall(r"id: '([0-9a-f]{8})[0-9a-f-]*', sha256: '([0-9a-f]{64})'", ts))
    v['approvedClusters'] = {k: hashlib.sha256(gzip.open(ROOT / 'public/approved-miami-clusters' / (k + '.json.gz')).read()).hexdigest() == h for k, h in approved.items()}
    r31 = json.load(open(V31 / 'Review.json'))
    v['production31'] = {b['name'] + '.glb': sha(V31 / (b['name'] + '.glb')) == b['assets']['final']['sha256'] for b in r31['buildings']}
    v['production31']['files'] = len(list(V31.iterdir()))
    # 2 the exported models read back
    P, T, tm, meta, mats = source.load_glb(OUT / 'Landscape.glb')
    v['landscapeGlb'] = dict(triangles=int(len(T)), groups=len(meta), boundsFt=[[round(float(x), 2) for x in P.min(0)], [round(float(x), 2) for x in P.max(0)]], sha256=sha(OUT / 'Landscape.glb'), matchesRecord=sha(OUT / 'Landscape.glb') == rec['files']['Landscape.glb'])
    Ps, Ts, tms, metas, _ = source.load_glb(OUT / 'Miami-site.glb')
    spaces = {m['space'] for m in metas}
    v['siteGlb'] = dict(triangles=int(len(Ts)), hasStageA='Exchange landscape' in spaces, earlierCourtDeckInScene='Exchange court' in spaces, sha256=sha(OUT / 'Miami-site.glb'))
    import rhino3dm as rh
    f = rh.File3dm.Read(str(OUT / 'Landscape.3dm'))
    bb = [o.Geometry.GetBoundingBox(True) for o in f.Objects]
    v['rhino'] = dict(objects=len(f.Objects), layers=len(f.Layers), units=str(f.Settings.ModelUnitSystem), zUpRangeFt=[round(min(b.Min.Z for b in bb), 2), round(max(b.Max.Z for b in bb), 2)],
                      matchesGlbHeight=abs(max(b.Max.Z for b in bb) - float(P[:, 1].max())) < .01)
    # 3 sheets and drawing scale
    from pypdf import PdfReader
    pdf = PdfReader(str(OUT / 'Stage-A.pdf'))
    v['sheets'] = dict(pages=len(pdf.pages), sizeIn=sorted({(round(float(p.mediabox.width) / 72, 3), round(float(p.mediabox.height) / 72, 3)) for p in pdf.pages}),
                       fonts=sorted({str(x.get_object()['/BaseFont']) for p in pdf.pages for x in p['/Resources']['/Font'].values()}))
    m = ill['07-court-plan']; im = np.asarray(Image.open(OUT / m['file']).convert('RGB')).astype(int); x0, x1, z0, z1 = m['window']; ppf = m['pxPerFt']
    row = int((1268 - x0) * ppf); col = int((D.DRIVE_Z - z0) * ppf); ref = im[row, col]
    same = np.abs(im[row] - ref).sum(1) < 40; a = col
    while a > 0 and same[a - 1]: a -= 1
    b = col
    while b < len(same) - 1 and same[b + 1]: b += 1
    v['scale'] = dict(drawing='07-court-plan', knownModelDimension='drive clear width 26 ft at X 1268', measuredPx=int(b - a + 1), pxPerFt=ppf, measuredFt=round((b - a + 1) / ppf, 2), sheetScale='1 in = %d ft' % m['sheetFtPerInch'],
                      sheetInches=round((b - a + 1) / ppf / m['sheetFtPerInch'], 4), effectivePpi=round(ppf * m['sheetFtPerInch'], 1))
    v['illustrations'] = {k: dict(px=x['px'], ppiOnSheet=round(x['pxPerFt'] * x['sheetFtPerInch'], 1) if 'sheetFtPerInch' in x else None) for k, x in ill.items()}
    v['model'] = rec['checks']
    json.dump(v, open(OUT / 'Verification.json', 'w'), indent=1)
    return v

def report(ill, v):
    rec = json.load(open(OUT / 'Landscape.json')); e = html.escape
    rows = ''
    for k, x in ill.items():
        scale = ('1 in = %d ft' % x['sheetFtPerInch']) if 'sheetFtPerInch' in x else ('ortho, %s ft high' % x['orthoHeightFt'] if 'orthoHeightFt' in x else ('66° lens' if x['kind'] == 'perspective' else '—'))
        ppi = '%.0f ppi at sheet scale' % (x['pxPerFt'] * x['sheetFtPerInch']) if 'sheetFtPerInch' in x else '—'
        phys = '%.2f × %.2f in' % (x['px'][0] / (x['pxPerFt'] * x['sheetFtPerInch']), x['px'][1] / (x['pxPerFt'] * x['sheetFtPerInch'])) if 'sheetFtPerInch' in x else '—'
        rows += f"<tr><td><a href='{e(x['file'])}'>{e(k)}</a></td><td>{e(x.get('title', ''))}</td><td>{e(x['kind'])}</td><td>{x['px'][0]} × {x['px'][1]}</td><td>{phys}</td><td>{ppi}</td><td>{e(scale)}</td><td>PNG</td></tr>"
    c = rec['checks']
    page = f"""<!doctype html><meta charset='utf-8'><title>The Interface / Production 3.2 Stage A</title>
<style>body{{background:#000;color:#B9BEC6;font:14px/1.5 Arial,Helvetica,sans-serif;margin:40px;max-width:1500px}}h1{{color:#F7F6F5;font-size:32px;margin:6px 0}}h2{{color:#D6AD4F;font-size:17px;margin:28px 0 8px}}
small{{color:#D6AD4F;font-weight:bold;letter-spacing:.12em}}a{{color:#9BD5E4}}table{{border-collapse:collapse;width:100%}}td,th{{border-bottom:1px solid #073C52;padding:5px 10px 5px 0;text-align:left;vertical-align:top}}th{{color:#F7F6F5}}
.g{{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}}.g img{{width:100%;display:block}}.g p{{margin:4px 0 0;font-size:12px}}</style>
<small>THE INTERFACE &nbsp;/&nbsp; MIAMI INNOVATION EXCHANGE &nbsp;+&nbsp; 03.2 STAGE A</small><h1>Inter-cluster Stepped Amphitheater landscape</h1>
<p>Stage A review, not a final board. Buildings are Production 3.1 (checkpoint fa874e0e), unchanged. Everything listed here is new and lives only in <code>production-3.2/v1</code>.</p>
<h2>Models</h2><table><tr><th>File</th><th>Content</th><th>Units</th></tr>
<tr><td><a href='Landscape.glb' download>Landscape.glb</a></td><td>New landscape, drive and court: {c['solids']['objects']} objects, {c['solids']['triangles']:,} triangles, {len(rec['layers'])} layers</td><td>world feet, GLB root in metres, Y up</td></tr>
<tr><td><a href='Landscape.3dm' download>Landscape.3dm</a></td><td>Same objects for Rhino, layers 70 to 83, named objects with user strings</td><td>feet, Z up (X, −Z, Y)</td></tr>
<tr><td><a href='Miami-site.glb' download>Miami-site.glb</a></td><td>Production 3.1 combined site with the earlier court deck left out and this landscape added</td><td>as Production 3.1</td></tr>
<tr><td><a href='Landscape.json'>Landscape.json</a></td><td>Verified source parameters, attachment boundaries, levels, areas, vehicle geometry, checks</td><td>world feet</td></tr>
<tr><td><a href='Verification.json'>Verification.json</a></td><td>Read-back of every export, protected-input hashes, sheet sizes, drawing-scale check</td><td></td></tr></table>
<h2>Sheets</h2><p><a href='Stage-A.pdf'>Stage-A.pdf</a> · {v['sheets']['pages']} sheets · 22 × 11 in landscape, black · vector text over model views · fonts {e(', '.join(v['sheets']['fonts']))}</p>
<h2>Illustrations</h2><table><tr><th>File</th><th>Title</th><th>Kind</th><th>Pixels</th><th>Size at sheet scale</th><th>Resolution</th><th>Scale</th><th>Format</th></tr>{rows}</table>
<h2>Checks</h2><p>Contact with the two polygons: {c['contact']['totalFt']} ft, all on Stepped Amphitheater perimeter ({c['contact']['southFt']} ft south, {c['contact']['northFt']} ft north). Overlap with either polygon: {c['contact']['insidePolygonsFt2']} ft².
Level, flush joints: {c['flush']['southFt']} ft south, {c['flush']['northFt']} ft north. Primary walk: {c['walk']['lengthFt']} ft, largest riser {c['walk']['maxRiserFt']} ft. Raised geometry inside the 26 ft + 2 ft × 13.5 ft vehicle envelope: {c['vehicleEnvelope']['raisedVerticesInside']} vertices.
Scale check: the 26 ft drive measures {v['scale']['measuredFt']} ft in the court plan.</p>
<p>Not verified: fire department access and turning, site grades, structural loading, accessibility, guards. See sheet A10.</p>
<h2>Views</h2><div class='g'>{''.join(f"<div><a href='{e(x['file'])}'><img loading='lazy' src='{e(x['file'])}'></a><p>{e(k)}</p></div>" for k, x in ill.items() if x['kind'] in ('axonometric', 'perspective', 'plan'))}</div>"""
    (OUT / 'Report.html').write_text(page, encoding='utf-8')

if __name__ == '__main__':
    ill = json.load(open(OUT / 'Illustrations.json'))
    r = review(ill); v = verify(ill); report(ill, v)
    print(json.dumps({k: v[k] for k in ('approvedClusters', 'production31', 'landscapeGlb', 'siteGlb', 'rhino', 'sheets', 'scale')}, indent=1))
