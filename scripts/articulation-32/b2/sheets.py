"""B2 / N072 review sheets on the 22 x 11 in master: furnished plan, occupied section, eye-level view.
  python -B sheets.py [1|2|3|all] [nopng]
Writes the working InDesign package to tmp/b2/package (IDML, Links) and the exports to production-3.2/v1/b2/sheets."""
import sys, json, shutil, re, zipfile
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/presentation')); sys.path.insert(0, str(HERE))
import sheet as S, idml
import model as Mo
from model import GROUND, MEZZ, OUT
import b2draw as D

B2 = json.loads((HERE / 'standards-b2.json').read_text()); S.STD['styles'].clear(); S.STD['styles'].update(B2['styles'])   # in memory only
W_, L_, ICE, BLUE, MID, CYAN, TEAL, DARK, DEEP, GOLD = S.STD['palette']; RULE = S.RULE
PKG = ROOT / 'tmp/b2/package'; LINKS = PKG / 'Links'; LINKS.mkdir(parents=True, exist_ok=True)
EXP = OUT / 'sheets'; EXP.mkdir(parents=True, exist_ok=True)
ILL = OUT / 'illustrations'; V = json.loads((OUT / 'Vectors.json').read_text()); CK = json.loads((OUT / 'Checks.json').read_text()); DR = json.loads((OUT / 'Drawings.json').read_text())
AN = B2['annotationPt']

class B2Sheet(S.Sheet):
    def __init__(self, name):
        super().__init__('packet', name, 'b2-unused'); self.dir = PKG
    def image(self, path, x, y, w=None, h=None, crop=None):
        path = Path(path); dst = LINKS / path.name
        if not dst.exists() or dst.stat().st_mtime < path.stat().st_mtime: shutil.copyfile(path, dst)
        return super().image(dst, x, y, w, h, crop)
    def diagram(self, key, x, y, w, h, draw):
        import pymupdf as fitz
        c = S.Canvas(w, h); draw(c); c.finish(); path = c.save(LINKS / ('%s-%s.pdf' % (self.name, key)))
        self.page.show_pdf_page(fitz.Rect(x, y, x + w, y + h), fitz.open(str(path)), 0)
        self.items.append(dict(t='link', kind='pdf', path=path, x=x, y=y, w=w, h=h, nat=(w, h), scale=1.0, off=(0, 0), layer='Illustrations'))
        self.links.append(dict(file=str(path.relative_to(ROOT)).replace('\\', '/'), vector=True, placedIn=[round(w / 72, 3), round(h / 72, 3)]))
    def write(self, png=True):
        out = super().write(png)
        # portable package: links relative to the IDML, as in the B1 packet
        f = out['idml']; tmp = S.TMP / f.name
        with zipfile.ZipFile(f) as zi, zipfile.ZipFile(tmp, 'w') as zo:
            for it in zi.infolist():
                b = zi.read(it.filename)
                if it.filename.startswith('Spreads/'): b = re.sub(rb'LinkResourceURI="[^"]*/([^"/]+)"', rb'LinkResourceURI="file:Links/\1"', b)
                zo.writestr(it, b, zipfile.ZIP_STORED if it.filename == 'mimetype' else zipfile.ZIP_DEFLATED)
        S.put(tmp, f)
        for k in ('pdf', 'webp', 'png'):
            if k in out: shutil.copyfile(out[k], EXP / out[k].name)
        shutil.copyfile(PKG / (self.name + '.json'), EXP / (self.name + '.json'))
        return out

def arrow(c, a, b, col=GOLD, w=1.0, head=5.0):
    a = np.array(a, float); b = np.array(b, float); d = b - a; L = np.linalg.norm(d); u = d / L; n = np.array([-u[1], u[0]])
    c.line([tuple(a), tuple(b - u * head * .8)], col, w); c.line([tuple(b), tuple(b - u * head + n * head * .45), tuple(b - u * head - n * head * .45)], None, 0, close=True, fill=col)

def tag(c, x, y, t, col=GOLD, size=AN):
    """Keyed circle tag (A, B, N4, R1, P1)."""
    w = max(c.width(t, size) + 6, size * 1.55); c.line([(x - w / 2, y - size * .78), (x + w / 2, y - size * .78), (x + w / 2, y + size * .78), (x - w / 2, y + size * .78)], None, 0, close=True, fill=col)
    c.text(x, y + size * .36, t, size, '#000000', 1)

def segs(c, data, f, styles):
    for k, (col, w, dash) in styles.items():
        for a0, b0, a1, b1 in data.get(k, []): c.line([f(a0, b0), f(a1, b1)], col, w, dash)

# ------------------------------------------------------------------------------------------- sheet 1: plan
def sheet1():
    s = B2Sheet('B2-01-N072-Furnished-Plan'); s.title('BAY EDGE', ' - GROUND PLAN'); s.footer()
    q = D.PLAN; k = 9.0; ox, oy = 36.0, 104.0; Wd, Hd = (q['z1'] - q['z0']) * k, (q['x1'] - q['x0']) * k
    s.put_text(36, 96, 'N072  /  NORTHERN WATERFRONT EDGE  /  GROUND +1.40  /  FURNISHED PLAN  /  1/8 IN = 1 FT  (1:96)', 'Label')
    s.image(ILL / 'N072-plan-ground.png', ox, oy, w=Wd)
    P = lambda x, z: ((q['z1'] - z) * k, (x - q['x0']) * k)
    def over(c):
        segs(c, V['plan-ground'], P, {'cut': (W_, 1.1, None), 'thin': (L_, .45, None), 'glass': (ICE, .9, None)})
        for ring in V['mezzFloor']: c.line([P(*p) for p in ring], L_, .8, [5, 3], close=True)
        # stair arrow and width dimension
        arrow(c, P(1260, -1956.2), P(1260, -1970.2), W_, 1.0, 6); c.label(*P(1263.6, -1963.0), 'UP  16 R', AN, W_)
        zc = -1955.35 - (GROUND + 4.0 - 1.98) / .578 * 1.0                      # tread cut by the 4 ft plan plane
        c.line([P(1257.4, zc + .6), P(1259.2, zc + .2), P(1260.8, zc - .9), P(1262.6, zc - .5)], W_, 1.1)
        a, b = P(1258, -1972.4), P(1262, -1972.4); c.line([a, b], GOLD, .6); c.line([(a[0] - 3, a[1]), (a[0] + 3, a[1])], GOLD, .6); c.line([(b[0] - 3, b[1]), (b[0] + 3, b[1])], GOLD, .6)
        c.label(a[0] - 4, (a[1] + b[1]) / 2 + 3.5, '4.0 ft', AN, GOLD, align=2)
        # N4: leaf as saved, swing arc, outward arrow
        n4 = V['N4']; hinge = np.array(n4['leafSeg'][1]); tip = np.array(n4['leafSeg'][0]); other = np.array(n4['jambs'][1])
        r = np.linalg.norm(tip - hinge); a0 = np.arctan2(*(other - hinge)[::-1]); a1 = np.arctan2(*(tip - hinge)[::-1])
        if a1 - a0 > np.pi: a1 -= 2 * np.pi
        if a0 - a1 > np.pi: a1 += 2 * np.pi
        arc = [P(*(hinge + r * np.array([np.cos(t), np.sin(t)]))) for t in np.linspace(a0, a1, 24)]
        c.line(arc, W_, .6, [2, 1.5]); c.line([P(*hinge), P(*tip)], W_, 1.4)
        ctr = np.array(CK['doors']['N4']['center']); ou = np.array(CK['doors']['N4']['outward'])
        arrow(c, P(*(ctr + ou * 1.0)), P(*(ctr + ou * 5.0)), GOLD, 1.6, 7)
        tu, tv = P(ctr[0] + 7.2, ctr[1] + 4.0); tag(c, tu, tv, 'N4  EXIT'); c.label(tu - 34, tv + 3.6, 'outward leaf 4.2 ft  /  4.1 ft clear', AN, W_, align=2)
        # routes
        rt = CK['routes']
        for key in ('critique-N4', 'stairFoot-northEdge'):
            pts = rt[key]['threeFootRoute']['points']; c.line([P(*p) for p in pts], ICE, 1.6)
        bad = rt['stairFoot-N4']['widestRoute']['points']; c.line([P(*p) for p in bad], GOLD, 1.3, [5, 3])
        x, z = rt['stairFoot-N4']['widestRoute']['narrowestAt']; u, v_ = P(x, z)
        c.line([(u - 5, v_ - 5), (u + 5, v_ + 5)], GOLD, 1.6); c.line([(u - 5, v_ + 5), (u + 5, v_ - 5)], GOLD, 1.6); tag(c, u - 16, v_ - 14, 'R1')
        arrow(c, P(1262.0, -1946.0), P(1262.0, -1940.6), ICE, 1.6, 6); c.label(*P(1265.2, -1943.0), 'TO N3', AN, ICE)
        # proposals
        for ring in V['screen54']: c.line([P(*p) for p in ring], GOLD, 1.0, [3, 2], close=True)
        u, v_ = P(1262.6, -1984.3); tag(c, u, v_ + 15, 'P1')
        for ring in V['rail']: c.line([P(*p) for p in ring], GOLD, 1.0, [3, 2], close=True)
        u, v_ = P(1284.8, -1999.4); tag(c, u, v_, 'P2')
        # sections A (stepped) and B
        sa = D.SEC; A = [P(1241.5, sa['zA']), P(sa['xs'], sa['zA']), P(sa['xs'], sa['zB']), P(1308.5, sa['zB'])]
        c.line(A, GOLD, 1.4, [10, 3, 2, 3])
        for pt, d in ((A[0], (0, -1)), (A[-1], (0, 1))):
            tag(c, pt[0], pt[1] + d[1] * 9, 'A'); arrow(c, (pt[0] + 2, pt[1]), (pt[0] + 13, pt[1]), GOLD, .9, 5)
        st = D.STAIR; Bp = [P(st['x'], st['z0']), P(st['x'], st['z1'])]; c.line(Bp, GOLD, 1.4, [10, 3, 2, 3])
        for pt in Bp: tag(c, pt[0], pt[1] - 10, 'B'); arrow(c, (pt[0], pt[1] + 2), (pt[0], pt[1] + 12), GOLD, .9, 5)
        # view camera
        e = D.VIEWS['i']; ex, ez = e['eye'][0], e['eye'][2]; d = np.array([e['at'][0] - ex, e['at'][2] - ez]); d /= np.linalg.norm(d)
        for s_ in (-.42, .42):
            rot = np.array([d[0] * np.cos(s_) - d[1] * np.sin(s_), d[0] * np.sin(s_) + d[1] * np.cos(s_)]); c.line([P(ex, ez), P(*(np.array([ex, ez]) + rot * 9))], GOLD, .7)
        tag(c, *P(ex + 3.2, ez + 3.4), 'VIEW')
        # room labels
        for x, z, t, col in ((1289.0, -2008.5, 'N-03  DESIGN STUDIOS AND MATERIAL LIBRARY', W_), (1281.6, -1983.4, 'CONTROLLED CONSULTATION', W_), (1275.7, -2004.4, 'CRITIQUE TABLE', W_),
                             (1295.6, -2031.3, 'WC', W_), (1286.5, -1956, 'N-02  SOFTWARE PROJECT LOFT', L_), (1249.5, -2012, 'STREET-SIDE WORK BAYS', L_), (1255.0, -1955.5, 'MEZZANINE ABOVE  +10.65', L_),
                             (1300.5, -2018.0, 'BAY GLAZING  /  BAY BEYOND', ICE), (1242.0, -1990.0, 'LETTER WALLS  /  STREET SIDE', L_)):
            c.label(*P(x, z), t, AN, col)
        x0 = 8; y0 = Hd - 16; L = 20 * k
        c.line([(x0, y0 - 4), (x0, y0), (x0 + L, y0), (x0 + L, y0 - 4)], W_, .8)
        for t in (5, 10): c.line([(x0 + t * k, y0), (x0 + t * k, y0 - 3)], W_, .6)
        c.text(x0, y0 + 12, '0', AN, W_); c.text(x0 + 10 * k, y0 + 12, '10', AN, W_, 1); c.text(x0 + L, y0 + 12, '20 ft', AN, W_, 1)
    s.diagram('plan-overlay', ox, oy, Wd, Hd, over)
    # right column: mezzanine and evening
    X0 = 1032.0; s.put_text(X0, 96, 'MEZZANINE +10.65  /  N-05  /  1/16 IN = 1 FT', 'Label')
    m = D.MEZZP; km = 4.5; mw, mh = (m['z1'] - m['z0']) * km, (m['x1'] - m['x0']) * km; mx, my = X0 + 8, 104.0
    s.image(ILL / 'N072-plan-mezzanine.png', mx, my, w=mw)
    Pm = lambda x, z: ((m['z1'] - z) * km, (x - m['x0']) * km)
    def mover(c):
        segs(c, V['plan-mezz'], Pm, {'cut': (W_, .8, None), 'glass': (ICE, .7, None)})
        arrow(c, Pm(1260, -1969.5), Pm(1260, -1957.0), W_, .9, 5)
        for x, z, t, col in ((1255.0, -1959.0, 'STAIR OPENING', W_), (1267.0, -2000.0, 'N-05  MEZZANINE', W_), (1284.0, -2006.0, 'N-03 CEILING BELOW', L_), (1263.5, -1967.5, 'DOWN  16 R', W_), (1278.0, -2036.5, 'WC', W_)):
            c.label(*Pm(x, z), t, AN, col)
    s.diagram('mezz-overlay', mx, my, mw, mh, mover)
    s.put_para(X0, my + mh + 16, 500, 'One stair serves the mezzanine. A second route from this level is not established (B1 sheets 11 and 20).', 'Note')
    y = my + mh + 44; s.put_text(X0, y, 'EVENING  /  PROPOSAL  /  SAME ROOM  /  1/16 IN = 1 FT', 'Label')
    e = DR['N072-plan-evening']; ew = (e['window'][3] - e['window'][2]) * 4.5; eh = (e['window'][1] - e['window'][0]) * 4.5
    s.image(ILL / 'N072-plan-evening.png', X0 + 8, y + 8, w=ew)
    tx = X0 + 8 + ew + 14
    yy = s.put_para(tx, y + 20, 1548 - tx, 'Daytime tables stay. Chairs stand back and people gather along the bay glazing and around the critique table.', 'Body')
    yy = s.put_para(tx, yy + 6, 1548 - tx, '22 people are drawn on free floor that passes the plan checks. This is not a capacity. Campus figures are about 800 at an evening gathering (Assignment 3, Client C).', 'Note')
    yb = y + 8 + eh + 22
    s.put_para(X0, yb, 516, 'The consultation room stands in the bay passage. From the stair, the saved route to N4 narrows to 2.68 ft beside it (R1). Opening one 7 ft screen (P1) leaves at least 3.1 ft all the way, a 100 ft walk.', 'Body')
    s.put_para(X0, yb + 50, 516, 'White: saved construction and furniture. Ice: routes at least 3 ft wide. Gold dashes: proposals P1 and P2, failed route to R1, sections A and B.', 'Note')
    return s

# ------------------------------------------------------------------------------------------- sheet 2: section
def sheet2():
    s = B2Sheet('B2-02-N072-Occupied-Section'); s.title('BAY EDGE', ' - OCCUPIED SECTION'); s.footer()
    q = D.SEC; k = 9.0; ox, oy = 58.5, 104.0; Wd, Hd = (q['x1'] - q['x0']) * k, (q['y1'] - q['y0']) * k
    s.put_text(36, 96, 'SECTION A  /  STEPPED CUT  /  LOOKING SOUTH  /  STREET LEFT, BAY RIGHT  /  1/8 IN = 1 FT  (1:96)', 'Label')
    s.image(ILL / 'N072-section-A.png', ox, oy, w=DR['N072-section-A']['px'][0] / D.PPF * k)
    P = lambda x, y: ((x - q['x0']) * k, (q['y1'] - y) * k)
    def over(c):
        ga = V['sectionA'].get('ground', [])
        # ground and seawall: fill below the cut line to the frame bottom
        for a0, b0, a1, b1 in ga:
            if max(b0, b1) > -1 and abs(b0 - b1) < .3: c.line([P(a0, b0), P(a1, b1), P(a1, q['y0']), P(a0, q['y0'])], None, 0, close=True, fill='#3A3C3E')
        wy = V['waterY']; c.line([P(1377.8, wy), P(q['x1'], wy)], BLUE, 1.2); c.line([P(1377.8, wy), P(q['x1'], wy), P(q['x1'], q['y0']), P(1377.8, q['y0'])], None, 0, close=True, fill=DEEP)
        segs(c, V['sectionA'], P, {'ground': (W_, 1.6, None), 'cut': (W_, 1.4, None), 'thin': (L_, .5, None), 'glass': (ICE, 1.1, None)})
        for y, t in ((GROUND, 'Ground  +1.40'), (MEZZ, 'Mezzanine  +10.65'), (20.6, 'Roof  +20.6'), (wy, 'Bay  %.1f' % wy)):
            c.line([P(1300, y), P(1372, y)], MID, .5, [2, 3]); c.label(*P(1362, y + .9), t, AN, W_)
        u0, v0 = P(q['xs'], q['y0'] + 1); u1, v1 = P(q['xs'], 24); c.line([(u0, v0), (u1, v1)], GOLD, .8, [6, 3])
        tag(c, u1 - 14, v1 - 2, 'A1'); tag(c, u1 + 14, v1 - 2, 'A2')
        for x, y, t, col in ((1233.0, 30.5, 'LETTER WALLS', W_), (1260.0, 16.0, 'STAIR BEYOND  /  PROJECTION', W_), (1252.0, 12.6, 'N-05  MEZZANINE', W_), (1272.2, 6.6, 'CONSULTATION  /  CUT', W_),
                             (1287.0, 7.4, 'BAY GLAZING', ICE), (1335.0, 2.6, 'BAY PROMENADE', L_), (1374.0, 4.4, 'SEAWALL', L_)):
            c.label(*P(x, y), t, AN, col)
        # floor-to-floor dimension at the stair
        xa = 1243.0; a, b = P(xa, GROUND), P(xa, MEZZ); c.line([a, b], GOLD, .7)
        for p_ in (a, b): c.line([(p_[0] - 3, p_[1]), (p_[0] + 3, p_[1])], GOLD, .7)
        c.label(a[0] - 4, (a[1] + b[1]) / 2 + 3.5, '9.25 ft', AN, GOLD, align=2)
        x0 = 8; y0 = Hd - 10; L = 20 * k; c.line([(x0, y0 - 4), (x0, y0), (x0 + L, y0), (x0 + L, y0 - 4)], W_, .8)
        c.text(x0 + L + 6, y0 + 3.5, '20 ft', AN, W_)
    s.diagram('section-overlay', ox, oy, Wd, Hd, over)
    # section B
    st = D.STAIR; kb = 9.0; bw, bh = (st['z1'] - st['z0']) * kb, (st['y1'] - st['y0']) * kb; bx, by = 36.0, oy + Hd + 34
    s.put_text(36, by - 8, 'SECTION B  /  STAIR  /  LOOKING TOWARD THE BAY  /  1/8 IN = 1 FT', 'Label')
    s.image(ILL / 'N072-section-B-stair.png', bx, by, w=DR['N072-section-B-stair']['px'][0] / D.PPF * kb)
    Pb = lambda z, y: ((z - st['z0']) * kb, (st['y1'] - y) * kb)
    def bover(c):
        segs(c, V['sectionB'], Pb, {'cut': (W_, 1.3, None), 'thin': (L_, .5, None), 'glass': (ICE, 1.0, None)})
        c.label(*Pb(-1957.5, 3.4), '16 R  x  6.9 in', AN, GOLD); c.label(*Pb(-1965.0, 2.2), '15 T  x  12 in', AN, GOLD)
        c.label(*Pb(-1975.0, MEZZ + 1.6), '+10.65', AN, W_); c.label(*Pb(-1948.5, GROUND + 1.0), '+1.40', AN, W_)
        x0 = 6; y0 = bh - 8; L = 10 * kb; c.line([(x0, y0 - 4), (x0, y0), (x0 + L, y0), (x0 + L, y0 - 4)], W_, .8); c.text(x0 + L + 5, y0 + 3.5, '10 ft', AN, W_)
    s.diagram('stair-overlay', bx, by, bw, bh, bover)
    tx = bx + bw + 30; tw = 1548 - tx
    y = s.put_para(tx, by + 6, 560, 'One straight flight of 16 risers joins the bay floor to the mezzanine. There is no landing and no return flight in the saved model, so B1 sheet 20 is read as the whole stair, not a first run.', 'Body')
    y = s.put_para(tx, y + 6, 560, 'A1 cuts at Z -1953 just north of the stair foot. A2 cuts at Z -1983.5 through the consultation room. Cut lines are vector; everything beyond is rendered in projection at the same 1/8 in scale, vertical equal to horizontal.', 'Note')
    y = s.put_para(tx, y + 6, 560, 'The S4 label is not on sheet 20. S4 is the fourth Southern door (sheets 2, 6 and 10). It is not carried forward.', 'Note')
    x2 = tx + 600; w2 = 1548 - x2
    s.put_text(x2, by + 6, 'STAIR  /  SAVED MODEL', 'Gold head')
    rows = [('Risers / treads', '16 / 15'), ('Rise / going', '6.9 in / 12 in'), ('Width', '4.0 ft'), ('Floor to floor', '9.25 ft'), ('Landings', 'none'), ('Clear height below mezzanine', '8.35 ft')]
    s.put_lines(x2, by + 26, [r[0] for r in rows], 'Table', 0, 200); s.put_lines(x2 + 290, by + 26, [r[1] for r in rows], 'Table', 2, 90)
    s.put_para(x2, by + 26 + 6 * 13 + 14, w2, 'Code compliance, guards and structure are not verified.', 'Note')
    s.put_para(tx, y + 18, 560, 'The bay floor stays low under the mezzanine and opens to its full height only at the stair, where the letter walls and the sky appear above.', 'Body')
    return s

# ------------------------------------------------------------------------------------------- sheet 3: view
def sheet3():
    s = B2Sheet('B2-03-N072-View-to-the-Bay'); s.title('BAY EDGE', ' - LOOKING TO THE BAY'); s.footer()
    e = DR['N072-view-toward-bay']; s.put_text(36, 96, 'EYE-LEVEL VIEW  /  CAMERA IN THE MODEL AT 5.25 FT  /  FROM THE STAIR FOOT TOWARD THE BAY  /  DAYTIME', 'Label')
    w, h = s.image(ILL / 'N072-view-toward-bay.png', 36, 104, w=1296)
    X0 = 1352.0; s.put_text(X0, 120, 'KEY  /  1/32 IN = 1 FT', 'Label')
    q = dict(x0=1240.0, x1=1310.0, z0=-2030.0, z1=-1940.0); k = 2.15; kw, kh = (q['z1'] - q['z0']) * k, (q['x1'] - q['x0']) * k
    P = lambda x, z: ((q['z1'] - z) * k, (x - q['x0']) * k)
    def key(c):
        segs(c, V['plan-ground'], P, {'cut': (L_, .5, None), 'glass': (ICE, .5, None)})
        v = D.VIEWS['i']; ex, ez = v['eye'][0], v['eye'][2]; d = np.array([v['at'][0] - ex, v['at'][2] - ez]); d /= np.linalg.norm(d)
        hf = np.arctan(np.tan(np.radians(v['fov']) / 2) * e['px'][0] / e['px'][1])
        pts = [P(ex, ez)] + [P(*(np.array([ex, ez]) + np.array([d[0] * np.cos(a) - d[1] * np.sin(a), d[0] * np.sin(a) + d[1] * np.cos(a)]) * 45)) for a in (-hf, hf)]
        c.line(pts, GOLD, .7, close=True); c.line([P(ex, ez), P(*(np.array([ex, ez]) + d * 45))], GOLD, .5, [2, 2])
        for ring in V['stairTreads']: c.line([P(*p) for p in ring], W_, .6, close=True)
        tag(c, *P(ex - 3.5, ez + 3.0), 'VIEW', size=9.5)
    s.diagram('key', X0, 128, kw, kh, key)
    y = 128 + kh + 22
    hfov = 2 * np.degrees(np.arctan(np.tan(np.radians(e['fovVerticalDeg']) / 2) * e['px'][0] / e['px'][1]))
    y = s.put_para(X0, y, 196, 'Same model, furniture and figures as the plan and section A. Eye 5.25 ft above the floor. Field %d degrees across, %d degrees high.' % (round(hfov), e['fovVerticalDeg']), 'Note')
    y = s.put_para(X0, y + 8, 196, 'Saved construction only. No proposal is shown in this view.', 'Note')
    s.put_para(36, 104 + h + 22, 1296, 'From the stair foot the double-height opening, the low soffit of the mezzanine and the faceted bay glazing line up on one sightline to the water. A consultation is under way behind the glass screens; the critique table and the bay passage lie beyond.', 'Body')
    return s

def review():
    names = ['B2-01-N072-Furnished-Plan', 'B2-02-N072-Occupied-Section', 'B2-03-N072-View-to-the-Bay']
    out = S.packet([EXP / (n + '.pdf') for n in names], EXP / 'B2-N072-Review.pdf'); print('review', out)
    jsx = '#target indesign\n// Open the B2 IDMLs in this extracted folder, bind their graphics to ./Links, save INDD beside them and export PDF; writes check.txt.\n(function(){\n var dir=File($.fileName).parent, files=dir.getFiles("*.idml"), log=[];\n var old=app.scriptPreferences.userInteractionLevel; app.scriptPreferences.userInteractionLevel=UserInteractionLevels.NEVER_INTERACT;\n try{ for(var h=0;h<files.length;h++){ var doc=app.open(files[h],true), name=decodeURI(files[h].name).replace(/\\.idml$/i,""), a=[name];\n  for(var i=0;i<doc.links.length;i++){ var l=doc.links[i], f=File(dir.fsName+"/Links/"+l.name); if(!f.exists){a.push("MISSING "+l.name);continue;}\n   if(l.status==LinkStatus.LINK_MISSING||File(l.filePath).fsName!==f.fsName) l.relink(f); l=doc.links[i]; if(l.status==LinkStatus.LINK_OUT_OF_DATE) l.update();\n   if(doc.links[i].status!=LinkStatus.NORMAL) a.push("LINK "+l.name+" "+doc.links[i].status); }\n  for(i=0;i<doc.fonts.length;i++) a.push(doc.fonts[i].name+" "+(doc.fonts[i].status==FontStatus.INSTALLED?"installed":"MISSING"));\n  doc.recompose(); var over=0; for(i=0;i<doc.textFrames.length;i++) if(doc.textFrames[i].overflows) over++;\n  a.push(doc.links.length+" links"); a.push(doc.textFrames.length+" frames, "+over+" overset"); a.push(doc.paragraphStyles.length+" paragraph styles");\n  for(i=0;i<doc.allGraphics.length;i++){var g=doc.allGraphics[i]; if(g.constructor.name=="Image") a.push("ppi "+g.effectivePpi);}\n  doc.save(File(dir.fsName+"/"+name+".indd")); doc.exportFile(ExportFormat.PDF_TYPE, File(dir.fsName+"/"+name+"-indesign.pdf"), false, app.pdfExportPresets.itemByName("[High Quality Print]"));\n  doc.close(SaveOptions.NO); log.push(a.join(" | ")); } }\n finally{ app.scriptPreferences.userInteractionLevel=old; }\n var r=File(dir.fsName+"/check.txt"); r.encoding="UTF-8"; r.open("w"); r.write(log.join("\\n")); r.close(); alert(log.join("\\n"));\n})();\n'
    (PKG / 'Open-local.jsx').write_text(jsx)
    (PKG / 'Readme.txt').write_text('B2 / N072 pilot. Extract the whole folder. Open an IDML directly, or run Open-local.jsx from the InDesign Scripts panel inside this folder: it binds every placed graphic to ./Links, saves the INDD files, exports PDFs and writes check.txt. Requires Changeling Neo Regular and Arial; no fonts are supplied. Diagram annotations are inside the linked vector PDFs; titles, footers, captions and notes are live text in named paragraph styles.')
    z = OUT / 'B2-N072-package.zip'; tmpz = S.TMP / z.name
    with zipfile.ZipFile(tmpz, 'w', zipfile.ZIP_DEFLATED) as zz:
        for f in sorted(PKG.rglob('*')):
            if f.is_file() and (f.suffix.lower() in ('.idml', '.jsx', '.txt') or f.parent.name == 'Links') and not f.name.endswith('-indesign.pdf'):
                zz.write(f, 'B2-N072/' + str(f.relative_to(PKG)).replace('\\', '/'))
    S.put(tmpz, z)
    with zipfile.ZipFile(z) as zz: assert zz.testzip() is None; print('package', z.name, len(zz.namelist()), 'files')

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'; png = 'nopng' not in sys.argv
    if which == 'review': review(); sys.exit()
    for n, f in (('1', sheet1), ('2', sheet2), ('3', sheet3)):
        if which in (n, 'all'):
            r = f().write(png)['report']; print(r['sheet'], r['checks'], r['rasterPpi'])
