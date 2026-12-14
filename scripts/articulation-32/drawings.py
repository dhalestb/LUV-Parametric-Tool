"""Stage A / Production 3.2 - review illustrations and the Stage A review sheets, all rendered from the model files.
Run after landscape.py:  python -B scripts/articulation-32/drawings.py"""
import json, os, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Point, LineString
import design as D, render as Rn, source, mesh as M
from design import G, T1, T2, LEVEL

OUT = source.OUT; ILL = OUT / 'illustrations'; ILL.mkdir(parents=True, exist_ok=True)
GOLD = '#D6AD4F'; SUN = (-0.45, 0.82, -0.36)
SKY = ((.55, .70, .84), (.93, .92, .88))

def plan_camera(x0, x1, z0, z1, ppf):
    """Plan view in the established sheet convention: Z to the right (north), X down (bay)."""
    W, H = int(round((z1 - z0) * ppf)), int(round((x1 - x0) * ppf))
    cam = Rn.Camera((0, 600, 0), (0, 0, 0), W, H, ortho_height=(x1 - x0), up=(0, 0, 1))
    cam.eye = np.array([(x0 + x1) / 2, 600.0, (z0 + z1) / 2]); cam.f = np.array([0, -1.0, 0]); cam.r = np.array([0, 0, 1.0]); cam.u = np.array([-1.0, 0, 0])
    cam.scale = ppf
    return cam

def section_camera(a, b, y0, y1, ppf, pad=0.0):
    """Vertical cut along a -> b (plan x, z), looking to the right-hand side of travel so a is left and b is right."""
    a, b = np.array(a, float), np.array(b, float); u = (b - a) / np.linalg.norm(b - a); L = np.linalg.norm(b - a)
    f = np.array([u[1], 0, -u[0]])                   # view direction; r = f x up = (u_x, 0, u_z)
    W, H = int(round(L * ppf)), int(round((y1 - y0) * ppf))
    mid = (a + b) / 2
    cam = Rn.Camera((0, 0, 0), (1, 0, 0), W, H, ortho_height=(y1 - y0))
    cam.f = f; cam.r = np.array([u[0], 0, u[1]]); cam.u = np.array([0, 1.0, 0]); cam.scale = ppf
    cam.eye = np.array([mid[0], (y0 + y1) / 2, mid[1]]) - f * 400.0
    return cam, 400.0

def overlay_lines(img, cam, lines, color=GOLD, width=5, ss=1):
    dr = ImageDraw.Draw(img)
    for pts in lines:
        xy = cam.project(np.asarray(pts, float)) / ss
        dr.line([tuple(p) for p in xy], fill=color, width=width, joint='curve')
    return img

def seg3d(seg, y):
    return [(x, y, z) for x, z in np.array(seg.coords)]

def saved_scene(d):
    """Original saved Stepped Amphitheater solids (rule id vertical-walls) from the two approved clusters."""
    s = Rn.Scene()
    for i, rec in enumerate((d['S'], d['N'])):
        for j, c in enumerate(rec['saved']['components']):
            P = np.array(c['mesh']['positions'], float).reshape(-1, 3); T = np.array(c['mesh']['indices'], np.int64).reshape(-1, 3)
            stage = 'performance' in c['id']
            s.add(P, T, Rn.rgb('#F1EFEC') * (0.86 if stage else 1.0), 'saved', group=1 + i * 100 + j)
        for j, c in enumerate(rec['saved']['letters']):
            P = np.array(c['mesh']['positions'], float).reshape(-1, 3); T = np.array(c['mesh']['indices'], np.int64).reshape(-1, 3)
            s.add(P, T, Rn.rgb('#B9BEC6'), 'letters', group=500 + i * 100 + j)
    return s.done()

def figures_for(d):
    W = d['walk']; pts = []
    def on(p, y): pts.append((p[0], y, p[1]))
    for a, y in ((30, T2), (64, T2), (104, T2), (236, T2), (262, T2)):
        p = W.interpolate(a); on((p.x, p.y), y); on((p.x + 2.2, p.y + 1.4), y)
    c = d['pts'][d['ic']]; on((c[0] - 4, c[1] - 3), G); on((c[0] + 3, c[1] + 6), G); on((c[0] + 1, c[1] - 9), G)
    for p in d['pockets']:
        if p['kind'] == 'deck':
            q = p['ring'].centroid; on((q.x, q.y), T1 + D.HALF); on((q.x + 2.5, q.y - 1), T1 + D.HALF)
    j = d['ic'] - 120; e = d['Rp'][j] + d['left'][j] * 9; on(e, T1); on(e + [1.5, 3], T1)
    j = d['ic'] + 95; e = d['Rp'][j] + d['left'][j] * 9; on(e, T1)
    for x, z in ((1160, -2190), (1164, -2187), (1215, -2150), (1100, -2135), (1240, -2105), (1288, -2150), (1289, -2100)): on((x, z), G)
    return pts

def run(only=None):
    d = D.build(); rec = json.load(open(OUT / 'Landscape.json'))
    made = json.load(open(OUT / 'Illustrations.json')) if (OUT / 'Illustrations.json').exists() else {}
    want = lambda k: only is None or k in only
    def save(name, im, **meta):
        im.save(ILL / (name + '.png')); made[name] = dict(file='illustrations/' + name + '.png', px=list(im.size), **meta); print(name, im.size, flush=True)
        json.dump(made, open(OUT / 'Illustrations.json', 'w'), indent=1)
    sc32 = Rn.load_scene('3.2'); Rn.add_figures(sc32, figures_for(d)); sc32 = sc32.done()
    focus = np.array([1175.0, 2, -2150.0])
    sh32 = Rn.shadow_map(sc32, SUN, focus, size=4000, extent=900)
    AS, AN = d['AS'], d['AN']
    gold3d = [seg3d(AS, 7.0), seg3d(AN, 6.2)]

    sv = saved_scene(d); shsv = Rn.shadow_map(sv, SUN, np.array([1175.0, 2, -2130.0]), size=3000, extent=900)
    cam = Rn.Camera(np.array([1178, 4, -2132.0]) + np.array([-330, 420, -120.0]), (1178, 4, -2132), 4500, 1500, ortho_height=262)
    terr = [[(x, rec0['datum'] + .78, z) for x, z in np.array(rec0['territory'].exterior.coords)] for rec0 in (d['S'], d['N'])]
    if want('source'):
      im, _ = Rn.render(sv, cam, sun=SUN, shadows=shsv, ambient=.5)
      overlay_lines(im, cam, terr, GOLD, 3); overlay_lines(im, cam, gold3d, GOLD, 11)
      save('01-saved-amphitheater-axon', im, title='Saved Stepped Amphitheater, both clusters', kind='axonometric', source='approved clusters 5012c4a1 + 9071c4ff, rule id vertical-walls')
    if want('source'):
      vw = Rn.load_scene('3.1', context=False, vw_only=True).done(); shvw = Rn.shadow_map(vw, SUN, np.array([1175.0, 2, -2130.0]), size=3000, extent=900)
      im, _ = Rn.render(vw, cam, sun=SUN, shadows=shvw, ambient=.5)
      overlay_lines(im, cam, terr, GOLD, 3); overlay_lines(im, cam, gold3d, GOLD, 11)
      save('02-developed-amphitheater-axon', im, title='Production 3.1 developed Stepped Amphitheater, both clusters', kind='axonometric', source='Production 3.1 Northern.glb + Southern.glb, vertical-walls and T1-T4 groups')

    # 2 combined site axonometrics
    for name, off, h, title in (('03-site-axon-street', (-340, 330, -230), 360, 'Combined site from the street side'), ('04-site-axon-bay', (330, 320, -250), 360, 'Combined site from the bay side'),
                                ('05-court-axon', (-190, 210, -150), 205, 'Exchange court and terraced strip')):
        if not want('axon'): break
        cam = Rn.Camera(focus + np.array(off, float), focus, 4400, 2200, ortho_height=h)
        im, _ = Rn.render(sc32, cam, sun=SUN, shadows=sh32, ambient=.48)
        overlay_lines(im, cam, gold3d, GOLD, 7)
        save(name, im, title=title, kind='axonometric', orthoHeightFt=h)

    # 3 plans (model rendered from above, sheet convention)
    plans = {'06-site-plan': (1005, 1405, -2570, -1710, 6.0, 50), '07-court-plan': (1046, 1292, -2312, -2030, 10.0, 30),
             '07s-attachment-south': (1054, 1124, -2314, -2234, 30.0, 10), '07n-attachment-north': (1152, 1232, -2098, -2018, 30.0, 10)}
    for name, (x0, x1, z0, z1, ppf, fpi) in plans.items():
        if not want('plans'): break
        cam = plan_camera(x0, x1, z0, z1, ppf)
        im, _ = Rn.render(sc32, cam, sun=(-0.5, 0.8, -0.33), shadows=sh32, ambient=.6, edge_strength=.5)
        save(name, im, title=name[3:].replace('-', ' '), kind='plan', window=[x0, x1, z0, z1], pxPerFt=ppf, sheetFtPerInch=fpi)
    if want('compare'):
      # matched comparison plans, one window
      win = (1040, 1320, -2500, -1770); ppf = 4.0
      cam = plan_camera(*win, ppf)
      im, _ = Rn.render(sv, cam, sun=(-0.5, 0.8, -0.33), shadows=shsv, ambient=.6); save('08a-compare-saved', im, kind='plan', window=list(win), pxPerFt=ppf, title='Original saved geometry')
      sc31 = Rn.load_scene('3.1').done(); sh31 = Rn.shadow_map(sc31, SUN, focus, size=3000, extent=900)
      im, _ = Rn.render(sc31, cam, sun=(-0.5, 0.8, -0.33), shadows=sh31, ambient=.6); save('08b-compare-31', im, kind='plan', window=list(win), pxPerFt=ppf, title='Production 3.1 with attachment boundaries')
      alone = Rn.load_scene('3.2', buildings=(), context=False).done(); sho = Rn.shadow_map(alone, SUN, focus, size=3000, extent=900)
      im, _ = Rn.render(alone, cam, sun=(-0.5, 0.8, -0.33), shadows=sho, ambient=.6); save('08d-compare-extension', im, kind='plan', window=list(win), pxPerFt=ppf, title='New three-dimensional extension alone')
      im, _ = Rn.render(sc32, cam, sun=(-0.5, 0.8, -0.33), shadows=sh32, ambient=.6); save('08e-compare-combined', im, kind='plan', window=list(win), pxPerFt=ppf, title='Combined site, Production 3.2 Stage A')
      try:
          tmp = Path(tempfile.mkdtemp()) / 'rej'
          subprocess.run(['pdftoppm', '-png', '-r', '200', '-f', '1', '-l', '1', str(source.V31 / 'Exchange-court.pdf'), str(tmp)], check=True)
          pg = Image.open(next(tmp.parent.glob('rej*.png'))).convert('RGB'); w, h = pg.size
          save('08c-compare-rejected', pg.crop((int(w * .02), int(h * .17), int(w * .41), int(h * .90))), kind='archived drawing', title='Rejected drawing-only proposal (archive, no geometry)')
      except Exception as e:
          print('rejected proposal raster unavailable:', e)


    if want('sections'):
      # 4 sections
      a, b = np.array([1066.5, -2305.6]), np.array([1203.0, -2038.3])
      cam, dist = section_camera(a, b, -3, 38, 18.75)
      im, info = Rn.render(sc32, cam, sun=(0.35, 0.8, -0.5), ambient=.62, dmin=dist, poche=Rn.rgb('#F7F6F5'), edge_strength=.6, dim=.62)
      save('09-section-longitudinal', im, kind='section', a=a.tolist(), b=b.tolist(), y=[-3, 38], pxPerFt=18.75, sheetFtPerInch=16, title='Longitudinal section through the connecting landscape')
      a2, b2 = np.array([1150.0, -2196.0]), np.array([1150.0, -2056.0])
      cam, dist = section_camera(a2, b2, -3, 31, 37.5)
      im, info = Rn.render(sc32, cam, sun=(0.35, 0.8, -0.5), ambient=.62, dmin=dist, poche=Rn.rgb('#F7F6F5'), edge_strength=.6, dim=.62)
      save('10-section-drive', im, kind='section', a=a2.tolist(), b=b2.tolist(), y=[-3, 31], pxPerFt=37.5, sheetFtPerInch=8, title='Cross section through the vehicle access drive')
      # sections across each attachment, through the flush T1 joint
      for name, seg, runs_, rec0, title in (('10s-section-south-attachment', AS, d['runsS'], d['S'], 'Section across the southern attachment'), ('10n-section-north-attachment', AN, d['runsN'], d['N'], 'Section across the northern attachment')):
          r = max([r for r in runs_ if r['k'] == 2], key=lambda r: r['b'] - r['a']); m0 = r['line'].interpolate(.5, normalized=True)
          p, q = r['line'].interpolate(.3, normalized=True), r['line'].interpolate(.7, normalized=True)
          t = np.array([q.x - p.x, q.y - p.y]); t /= np.linalg.norm(t); n = np.array([-t[1], t[0]])
          if not rec0['territory'].contains(Point(m0.x + n[0] * 3, m0.y + n[1] * 3)): n = -n
          a3, b3 = np.array([m0.x, m0.y]) - n * 34, np.array([m0.x, m0.y]) + n * 34
          cam, dist = section_camera(a3, b3, -3, 27, 37.5)
          im, info = Rn.render(sc32, cam, sun=(0.35, 0.8, -0.5), ambient=.62, dmin=dist, poche=Rn.rgb('#F7F6F5'), edge_strength=.6, dim=.62)
          save(name, im, kind='section', a=a3.tolist(), b=b3.tolist(), y=[-3, 27], pxPerFt=37.5, sheetFtPerInch=8, title=title, boundaryAt=34.0)

    # 5 eye-level perspectives
    W = d['walk']; eye_h = 5.3
    def at(aw, y, look, yl=None, lift=0):
        p = W.interpolate(aw); q = W.interpolate(look)
        return (p.x, y + eye_h + lift, p.y), (q.x, (yl if yl is not None else y) + 3.5, q.y)
    c = d['pts'][d['ic']]
    views = {'11-view-upper-terrace-north': at(46, T2, 150, T1), '12-view-crossing-north': ((c[0] - 2, G + eye_h, c[1] - 24), (c[0] + 22, T1 + 3, c[1] + 70)),
             '13-view-court-to-terraces': ((1150, G + eye_h, -2190), (1104, T1 + 1, -2206)), '14-view-north-limb-south': at(250, T2, 150, G),
             '15-view-from-southern-terrace': ((1092.5, T2 + eye_h, -2298.5), (1086, T1, -2236)), '16-view-drive-from-street': ((1072, D.STREET_Y(-2126) + eye_h, -2126.5), (1200, G + 4, -2126))}
    for name, (eye, tgt) in views.items():
        if not want('views'): break
        cam = Rn.Camera(eye, tgt, 3300, 1650, fov=66)
        im, _ = Rn.render(sc32, cam, sun=SUN, shadows=sh32, ambient=.5, sky=SKY, fog=(120, 900, .35, (.86, .88, .88)), edge_strength=.45)
        save(name, im, kind='perspective', eye=[round(float(v), 2) for v in eye], target=[round(float(v), 2) for v in tgt], fov=66, title=name[3:].replace('-', ' '))
if __name__ == '__main__':
    run(sys.argv[1:] or None)
