"""B2.1 / N072 presentation sheets on the 22 x 11 in master, after N072-Studio-Boards.pdf (presentation reference):
  01 ground plan, 02 studio section, 03 inside the studio.   python -B sheets.py [1|2|3|all] [nopng] | review
Working InDesign package: tmp/b2-1/package (IDML + Links). Exports: production-3.2/v1/b2-1/sheets.
Presentation rule (B2.1): no analysis overlays, route tests, test codes or production history on the sheets; those stay in the technical record."""
import sys, json, shutil, re, zipfile
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/presentation')); sys.path.insert(0, str(HERE))
import sheet as S, idml
import model as Mo
from model import GROUND, MEZZ, OUT
import b2draw as D

STD = json.loads((HERE / 'standards-b21.json').read_text()); S.STD['styles'].clear(); S.STD['styles'].update(STD['styles'])   # in memory only
W_, L_, ICE, BLUE, MID, CYAN, TEAL, DARK, DEEP, GOLD = S.STD['palette']
PKG = ROOT / 'tmp/b2-1/package'; LINKS = PKG / 'Links'; LINKS.mkdir(parents=True, exist_ok=True)
EXP = OUT / 'sheets'; EXP.mkdir(parents=True, exist_ok=True)
ILL = OUT / 'illustrations'; V = json.loads((OUT / 'Vectors.json').read_text()); CK = json.loads((OUT / 'Checks.json').read_text()); DR = json.loads((OUT / 'Drawings.json').read_text())
AN = STD['annotationPt']; SC = STD['scaleLabelPt']; INK = '#111111'; GROUNDFILL = '#3A3C3E'
NAMES = ['N072-01-Ground-Plan', 'N072-02-Studio-Section', 'N072-03-Inside-the-Studio']
HEADER = 'THE INTERFACE     /     NORTHERN CLUSTER     /     WATERFRONT STUDIO     /     N072'

class Board(S.Sheet):
    def __init__(self, name, rest):
        super().__init__('packet', name, 'b2-1-unused'); self.dir = PKG
        self.title('BAY EDGE', rest); self.footer(); self.put_text(1548, 51.5, HEADER, 'Header', align=2, width=440)
    def image(self, path, x, y, w=None, h=None, crop=None):
        path = Path(path); dst = LINKS / (path.stem + ('-key' if crop else '') + path.suffix)
        if crop:
            from PIL import Image
            Image.open(path).crop(crop).save(dst, dpi=(300, 300)); crop = None
        elif not dst.exists() or dst.stat().st_mtime < path.stat().st_mtime: shutil.copyfile(path, dst)
        return super().image(dst, x, y, w, h)
    def diagram(self, key, x, y, w, h, draw):
        import pymupdf as fitz
        c = S.Canvas(w, h); draw(c); c.finish(); path = c.save(LINKS / ('%s-%s.pdf' % (self.name, key)))
        self.page.show_pdf_page(fitz.Rect(x, y, x + w, y + h), fitz.open(str(path)), 0)
        self.items.append(dict(t='link', kind='pdf', path=path, x=x, y=y, w=w, h=h, nat=(w, h), scale=1.0, off=(0, 0), layer='Illustrations'))
        self.links.append(dict(file=str(path.relative_to(ROOT)).replace('\\', '/'), vector=True, placedIn=[round(w / 72, 3), round(h / 72, 3)]))
    def write(self, png=True):
        out = super().write(png)
        f = out['idml']; tmp = S.TMP / f.name                      # portable package: links relative to the IDML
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

def arrow(c, a, b, col=W_, w=1.0, head=6.0):
    a = np.array(a, float); b = np.array(b, float); d = b - a; L = np.linalg.norm(d); u = d / L; n = np.array([-u[1], u[0]])
    c.line([tuple(a), tuple(b - u * head * .8)], col, w); c.line([tuple(b), tuple(b - u * head + n * head * .42), tuple(b - u * head - n * head * .42)], None, 0, close=True, fill=col)

def mark(c, x, y, t, d):
    """Section mark: black disc, white letter, small white pointer in the viewing direction d."""
    r = 8.0; ang = np.linspace(0, 2 * np.pi, 33)
    c.line([(x + r * np.cos(a), y + r * np.sin(a)) for a in ang], W_, .7, close=True, fill='#000000'); c.text(x, y + 3.7, t, 10.5, W_, 1)
    d = np.array(d, float); d /= np.linalg.norm(d); n = np.array([-d[1], d[0]]); p = np.array([x, y]) + d * (r + 1.5)
    c.line([tuple(p + n * 3.2), tuple(p + d * 4.5), tuple(p - n * 3.2)], None, 0, close=True, fill=W_)

def segs(c, data, f, styles):
    for k, (col, w, dash) in styles.items():
        for a0, b0, a1, b1 in data.get(k, []): c.line([f(a0, b0), f(a1, b1)], col, w, dash)

def leader(c, text, tx, ty, target, col=W_, size=AN):
    """Label centred at (tx, baseline ty) on the black field, with a thin leader to a point on the drawing."""
    c.text(tx, ty, text, size, col, 1); top = ty - size - 2; x, y = target
    pts = [(tx, top), (tx, max(y + 14, min(top, y + 40))), (x, y)] if abs(tx - x) > 2 else [(tx, top), (x, y)]
    c.line(pts, col, .6); c.line([(x + 1.6 * np.cos(a), y + 1.6 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 13)], None, 0, close=True, fill=col)

def scalebar(c, x0, y0, k, size=SC):
    L = 20 * k; c.line([(x0, y0 - 4), (x0, y0), (x0 + L, y0), (x0 + L, y0 - 4)], W_, .8)
    c.line([(x0 + 10 * k, y0), (x0 + 10 * k, y0 - 3)], W_, .6)
    c.text(x0, y0 + 12, '0', size, W_, 1); c.text(x0 + 10 * k, y0 + 12, '10', size, W_, 1); c.text(x0 + L, y0 + 12, '20 ft', size, W_, 1)

def treads(c, f, cut, solid=W_, dashed=L_):
    """Plan stair from the saved treads: treads below the cut plane solid, a cut break, treads above dashed; stringers likewise."""
    T = V['treads']; below = [t for t in T if t[4] < cut]; above = [t for t in T if t[4] >= cut]
    for x0, x1, z0, z1, y in below: c.line([f(x0, z0), f(x1, z0), f(x1, z1), f(x0, z1)], solid, .7, close=True)
    for x0, x1, z0, z1, y in above: c.line([f(x0, z0), f(x1, z0), f(x1, z1), f(x0, z1)], dashed, .5, [2.5, 2], close=True)
    if above and below:
        zb = (below[-1][2] + above[0][3]) / 2 - .15; x0, x1 = T[0][0], T[0][1]
        c.line([f(x0 - .35, zb + .55), f(x0 + 1.4, zb + .55), f(x0 + 2.0, zb - .25), f(x0 + 2.6, zb + .35), f(x1 + .35, zb - .45)], solid, 1.3)   # cut break
    return below, above

# ------------------------------------------------------------------------------------------- 01 ground plan
def sheet1():
    s = Board(NAMES[0], ' - GROUND PLAN')
    q = D.PLAN; k = 9.0; ox, oy = 36.0, 104.0; Wd, Hd = (q['z1'] - q['z0']) * k, (q['x1'] - q['x0']) * k
    s.put_text(36, 94, 'WORK AND CONSULTATION     /     1/8 IN = 1 FT', 'Label')
    s.image(ILL / 'N072-plan-ground.png', ox, oy, w=Wd)
    P = lambda x, z: ((q['z1'] - z) * k, (x - q['x0']) * k)
    def over(c):
        segs(c, V['plan-ground'], P, {'glass': (ICE, 1.0, None)})                          # pale cyan is used only for glazing
        for ring in V['mezzFloor']: c.line([P(*p) for p in ring], '#5E5A52', .6, [5, 3], close=True)   # edge of the mezzanine above
        r0 = np.array(V['mezzFloor'][0]); j = int(np.argmin(np.hypot(r0[:, 0] - 1284.5, r0[:, 1] + 2011.0))); u_, v_ = P(*r0[j])
        c.text(u_ + 6, v_ + 13, 'Edge of mezzanine above', 10, '#3A372F', 0)
        below, above = treads(c, P, GROUND + 4.0, INK, '#5E5A52')
        sx0, sx1 = V['treads'][0][0], V['treads'][0][1]; zf, zh = V['treads'][0][3], V['treads'][-1][2]
        arrow(c, P((sx0 + sx1) / 2, zf - .25), P((sx0 + sx1) / 2, zh + .2), INK, 1.0, 6)
        c.text(*P(sx1 + 2.4, (zf + zh) / 2 + 4.2), 'To mezzanine', AN, INK, 0)
        # exits: N4 at the actual door, outward; N3 off the plan along the route north of the stair
        n4 = V['N4']; hinge = np.array(n4['leafSeg'][1]); tip = np.array(n4['leafSeg'][0]); other = np.array(n4['jambs'][1])
        r = np.linalg.norm(tip - hinge); a0 = np.arctan2(*(other - hinge)[::-1]); a1 = np.arctan2(*(tip - hinge)[::-1])
        if a1 - a0 > np.pi: a1 -= 2 * np.pi
        if a0 - a1 > np.pi: a1 += 2 * np.pi
        c.line([P(*(hinge + r * np.array([np.cos(t), np.sin(t)]))) for t in np.linspace(a0, a1, 24)], W_, .6, [2, 1.5]); c.line([P(*hinge), P(*tip)], W_, 1.4)
        ctr = np.array(CK['doors']['N4']['center']); ou = np.array(CK['doors']['N4']['outward'])
        arrow(c, P(*(ctr + ou * .8)), P(*(ctr + ou * 5.2)), GOLD, 1.6, 7)
        leader(c, 'Exit N4', 939.5, 597.0, P(*(ctr + ou * .3)), GOLD)
        nz = q['z1'] - .35; arrow(c, P(1263.2, -1947.5), P(1263.2, nz), INK, 1.1, 6); c.text(*P(1265.0, nz - .8), 'Toward exit N3', AN, INK, 0)
        # what the rooms are for
        for t, x, z, tx, ty in (('Worktables', 1273.3, -1955.8, 167.0, 412.0), ('Consultation room', 1276.4, -1979.4, 330.0, 404.0),
                                ('Review table', 1278.8, -1999.3, 513.0, 476.0), ('Restroom', 1298.0, -2028.5, 748.0, 578.0)):
            leader(c, t, tx, ty, P(x, z))
        # section marks
        sa = D.SEC; A = [P(1241.0, sa['zA']), P(sa['xs'], sa['zA']), P(sa['xs'], sa['zB']), P(1309.0, sa['zB'])]
        c.line(A, '#8A8F96', .8, [9, 3, 2, 3]); mark(c, A[0][0], A[0][1] + 10, 'A', (1, 0)); mark(c, A[-1][0], A[-1][1] - 10, 'A', (1, 0))
        st = D.STAIR; B = [P(st['x'], st['z0'] + .2), P(st['x'], st['z1'] - .3)]; c.line(B, '#8A8F96', .8, [9, 3, 2, 3])
        for pt in B: mark(c, pt[0], pt[1] - 9, 'B', (0, 1))
        scalebar(c, 15, 590, k)
    s.diagram('plan', ox, oy, Wd, Hd, over)
    # mezzanine
    X0 = 1040.0; s.put_text(X0, 94, 'MEZZANINE     /     1/16 IN = 1 FT', 'Label')
    m = D.MEZZP; km = 4.5; mw, mh = (m['z1'] - m['z0']) * km, (m['x1'] - m['x0']) * km
    s.image(ILL / 'N072-plan-mezzanine.png', X0, 104, w=mw)
    Pm = lambda x, z: ((m['z1'] - z) * km, (x - m['x0']) * km)
    def mover(c):
        segs(c, V['plan-mezz'], Pm, {'glass': (ICE, .7, None)})
        for ring in V['mezzFloor']: c.line([Pm(*p) for p in ring], W_, .8, close=True)     # open edge of the mezzanine
        for x0, x1, z0, z1, y in V['treads']: c.line([Pm(x0, z0), Pm(x1, z0), Pm(x1, z1), Pm(x0, z1)], W_, .4, close=True)
        sx = (V['treads'][0][0] + V['treads'][0][1]) / 2; arrow(c, Pm(sx, V['treads'][-1][2] + .2), Pm(sx, V['treads'][0][3] - .3), W_, .9, 5)
        c.label(*Pm(V['treads'][0][1] + 3.4, (V['treads'][0][3] + V['treads'][-1][2]) / 2), 'To ground floor', 10, W_)
    s.diagram('mezzanine', X0, 104, mw, mh, mover)
    s.put_para(X0, 410, 490, 'The mezzanine follows the curved wall, with desks at either end. From the top of the stair, designers look down into the studio.', 'Body')
    s.put_text(X0, 458, 'EVENING GATHERING     /     1/16 IN = 1 FT', 'Label')
    e = DR['N072-plan-evening']; ew = (e['window'][3] - e['window'][2]) * 4.5
    w_, h_ = s.image(ILL / 'N072-plan-evening.png', X0, 468, w=ew)
    s.put_para(X0 + ew + 17, 483, 1548 - (X0 + ew + 17), 'For evening reviews, drawings are laid out on the worktables and chairs move aside so visitors can gather along the bay windows.', 'Body')
    s.put_text(X0, 700, 'MEETING WITH CLIENTS', 'Label')
    s.put_para(X0, 720, 500, 'Glass screens give designers and clients a separate place to meet within the open studio. The passage to Exit N4 narrows at the corner of this room.', 'Body')
    return s

# ------------------------------------------------------------------------------------------- 02 studio section
def sheet2():
    s = Board(NAMES[1], ' - STUDIO SECTION')
    q = D.SEC; k = 9.0; ox, oy = 58.5, 104.0; Wd, Hd = (q['x1'] - q['x0']) * k, (q['y1'] - q['y0']) * k
    s.put_text(36, 94, 'SECTION A     /     FROM THE STREET TO THE BAY     /     1/8 IN = 1 FT', 'Label')
    s.image(ILL / 'N072-section-A.png', ox, oy, w=DR['N072-section-A']['px'][0] / D.PPF * k)
    P = lambda x, y: ((x - q['x0']) * k, (q['y1'] - y) * k)
    wf = V['waterfrontA']; st_ = wf['proposed']['station']; sxp, syp, wxp, wyp = st_[1:5]; wy = V['waterY']
    wall = wf['Retaining Wall']; wx0 = min(min(s_[0], s_[2]) for s_ in wall); wx1 = max(max(s_[0], s_[2]) for s_ in wall)
    def over(c):
        for a0, b0, a1, b1 in V['sectionA'].get('ground', []):                              # ground below the cut line
            if max(b0, b1) > -1 and abs(b0 - b1) < .3 and min(a0, a1) < sxp + .01: c.line([P(a0, b0), P(a1, b1), P(a1, q['y0']), P(a0, q['y0'])], None, 0, close=True, fill=GROUNDFILL)
        c.line([P(wx0, wyp), P(wx1, wyp), P(wx1, q['y0']), P(wx0, q['y0'])], W_, 1.4, close=True, fill=GROUNDFILL)
        c.line([P(1377.69, wy), P(q['x1'], wy), P(q['x1'], q['y0']), P(1377.69, q['y0'])], None, 0, close=True, fill=DEEP); c.line([P(wx1, wy), P(q['x1'], wy)], BLUE, 1.1)
        # proposed connection: separate, gold, meeting each surface at its own level
        c.line([P(sxp, syp), P(wxp, wyp), P(wxp, wyp - 1.0), P(sxp, syp - 1.0)], GOLD, .9, close=True, fill=GOLD)
        segs(c, V['sectionA'], P, {'thin': (L_, .45, None), 'glass': (ICE, 1.0, None), 'cut': (W_, 1.5, None)})   # beyond / glazing / cut structure
        c.line([P(q['x0'], syp), P(sxp, syp)], W_, 1.5)
        for y, t in ((20.6, 'Roof'), (MEZZ, 'Mezzanine'), (GROUND, 'Ground floor')):
            c.line([P(1300, y), P(1323, y)], L_, .5, [2, 3]); c.text(P(1310.5, y)[0], P(1310.5, y)[1] - 4, t, AN, W_, 1)
        c.text(P(1310.5, 5.6)[0], P(1310.5, 5.6)[1], 'Bay-facing windows', AN, W_, 1); c.line([P(1300.4, 5.0), P(1289.2, 5.0)], ICE, .6)
        c.text(P(1345.0, 1.6)[0], P(1345.0, 1.6)[1], 'Waterfront promenade', AN, W_, 1)
        g = P((sxp + wxp) / 2, syp + .1); c.text(g[0] - 40, g[1] - 44, 'Proposed connection to seawall', AN, GOLD, 2); c.line([(g[0] - 36, g[1] - 47.5), (g[0], g[1] - 47.5), (g[0], g[1] - 1)], GOLD, .6)
        c.text(P(q['x1'] - .4, wy)[0], P(q['x1'], wy)[1] - 5, 'Bay', AN, BLUE, 2)
        scalebar(c, 13.5, Hd - 26, k)
    s.diagram('section-A', ox, oy, Wd, Hd, over)
    # section B
    st = D.STAIR; kb = 9.0; bw, bh = (st['z1'] - st['z0']) * kb, (st['y1'] - st['y0']) * kb; bx, by = 36.0, 534.0
    s.put_text(36, 523, 'SECTION B     /     STAIR TO THE MEZZANINE     /     1/8 IN = 1 FT', 'Label')
    s.image(ILL / 'N072-section-B-stair.png', bx, by, w=DR['N072-section-B-stair']['px'][0] / D.PPF * kb)
    Pb = lambda z, y: ((z - st['z0']) * kb, (st['y1'] - y) * kb)
    def bover(c):
        segs(c, V['sectionB'], Pb, {'thin': (L_, .45, None), 'glass': (ICE, .9, None), 'cut': (W_, 1.4, None)})
        za = -1978.6; a, b = Pb(za, GROUND), Pb(za, MEZZ); c.line([a, b], GOLD, .7)
        for p_ in (a, b): c.line([(p_[0] - 3, p_[1]), (p_[0] + 3, p_[1])], GOLD, .7)
        c.label(a[0] + 5, (a[1] + b[1]) / 2 + 4, '9 ft 3 in', AN, GOLD, align=0)
    s.diagram('section-B', bx, by, bw, bh, bover)
    s.put_text(378, 562, 'TWO LEVELS OF WORKSPACE', 'Label')
    y = s.put_para(378, 585, 400, 'One straight stair, 4 ft wide, rises 9 ft 3 in from the studio floor to the mezzanine without a landing. Beside it, the floor opens to the full height, so people on the two levels can see one another.', 'Body')
    s.put_para(378, y + 16, 400, 'Toward the street, designers work on both floors. Toward the bay, a single floor with a lower ceiling holds the consultation room and looks out through the bay-facing windows to the promenade.', 'Body')
    # proposed waterfront edge, 3/8 in = 1 ft, from the same context cut
    kd = 27.0; dx0, dx1, dy0, dy1 = sxp - 4.2, wx1 + 2.2, -3.9, 1.85; dw, dh = (dx1 - dx0) * kd, (dy1 - dy0) * kd; DX, DY = 809.0, 582.0
    s.put_text(809, 523, 'PROPOSED WATERFRONT EDGE     /     3/8 IN = 1 FT', 'Label')
    Pd = lambda x, y: ((x - dx0) * kd, (dy1 - y) * kd)
    def dover(c):
        c.line([Pd(dx0, syp), Pd(sxp, syp), Pd(sxp, dy0), Pd(dx0, dy0)], None, 0, close=True, fill=GROUNDFILL); c.line([Pd(dx0, syp), Pd(sxp, syp)], W_, 1.3)
        c.line([Pd(wx0, wyp), Pd(wx1, wyp), Pd(wx1, dy0), Pd(wx0, dy0)], W_, 1.3, close=True, fill=GROUNDFILL)
        c.line([Pd(wx1, wy), Pd(dx1, wy), Pd(dx1, dy0), Pd(wx1, dy0)], None, 0, close=True, fill=DEEP); c.line([Pd(wx1, wy), Pd(dx1, wy)], BLUE, 1.1)
        c.line([Pd(sxp, syp), Pd(wxp, wyp), Pd(wxp, wyp - 1.0), Pd(sxp, syp - 1.0)], GOLD, 1.0, close=True, fill=GOLD)
        c.line([Pd(sxp, syp - 1.0), Pd(sxp, dy0)], L_, .5, [3, 2]); c.line([Pd(wxp, wyp - 1.0), Pd(wxp, dy0)], L_, .5, [3, 2])
        y_ = dy1 - .5; a, b = Pd(sxp, y_), Pd(wxp, y_); c.line([a, b], GOLD, .7)
        for p_ in (a, b): c.line([(p_[0], p_[1] - 3), (p_[0], p_[1] + 3)], GOLD, .7)
        gap = wxp - sxp; c.text((a[0] + b[0]) / 2, a[1] - 5, '%d ft %d in' % (int(gap), round((gap % 1) * 12)), AN, GOLD, 1)
        c.text(*Pd(dx0 + .15, syp + .35), 'Promenade +0.65 ft', 10, W_, 0)
        c.text(Pd(wx1, wyp)[0], Pd(wx1, wyp + .35)[1], 'Seawall +0.71 ft', 10, W_, 2)
        c.text(*Pd((sxp + wxp) / 2, syp - 1.75), 'Proposed paving', AN, GOLD, 1)
        c.text(*Pd((sxp + wxp) / 2, -3.0), 'Ground below not modelled', 10, L_, 1)
        c.text(Pd(dx1 - .2, wy)[0], Pd(dx1, wy - .75)[1], 'Bay', AN, BLUE, 2)
    s.diagram('waterfront-edge', DX, DY, dw, dh, dover)
    s.put_text(1259, 562, 'EXTENDING THE PROMENADE', 'Label')
    lo, hi = wf['proposed']['frontage']['gapFt']; f = lambda v: '%d ft %d in' % (int(v), round((v % 1) * 12)) if round((v % 1) * 12) < 12 else '%d ft' % (int(v) + 1)
    s.put_para(1259, 585, 280, 'Along the studio frontage the promenade paving stops %s to %s short of the seawall. A new strip of paving, shown in gold, would join the two at their own levels so people can walk and pause at the water. It is a proposal awaiting approval.' % (f(lo), f(hi)), 'Body')
    return s

# ------------------------------------------------------------------------------------------- 03 inside the studio
def sheet3():
    s = Board(NAMES[2], ' - INSIDE THE STUDIO')
    s.put_text(36, 94, 'FROM THE STAIR TOWARD THE BAY', 'Label')
    w, h = s.image(ILL / 'N072-view-toward-bay.png', 36, 104, w=1296)
    X0 = 1352.0; s.put_text(X0, 118, 'GROUND FLOOR', 'Label')
    q = D.PLAN; kx = dict(x0=1242.0, x1=1300.0, z0=-2030.0, z1=-1940.0); k = 193.5 / (kx['z1'] - kx['z0']); ppf = DR['N072-plan-ground']['pxPerFt']
    crop = (int(round((q['z1'] - kx['z1']) * ppf)), int(round((kx['x0'] - q['x0']) * ppf)), int(round((q['z1'] - kx['z0']) * ppf)), int(round((kx['x1'] - q['x0']) * ppf)))
    kw, kh = s.image(ILL / 'N072-plan-ground.png', X0, 128, w=193.5, crop=crop)
    P = lambda x, z: ((kx['z1'] - z) * k, (x - kx['x0']) * k)
    v = dict(D.VIEWS[D.CHOSEN]); e = DR['N072-view-toward-bay']; hf = np.radians(e['fovHorizontalDeg']) / 2
    def key(c):
        ex, ez = v['eye'][0], v['eye'][2]; d = np.array([v['at'][0] - ex, v['at'][2] - ez]); d /= np.linalg.norm(d)
        rot = lambda a: np.array([d[0] * np.cos(a) - d[1] * np.sin(a), d[0] * np.sin(a) + d[1] * np.cos(a)])
        for a in (-hf, hf): c.line([P(ex, ez), P(*(np.array([ex, ez]) + rot(a) * 24))], '#000000', .5, [2, 1.5])
        arrow(c, P(ex, ez), P(*(np.array([ex, ez]) + d * 22)), '#000000', 1.3, 6)
        c.line([(P(ex, ez)[0] + 3.2 * np.cos(t), P(ex, ez)[1] + 3.2 * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 17)], '#000000', .8, close=True, fill=GOLD)
    s.diagram('key', X0, 128, kw, kh, key)
    s.put_text(X0, 284, 'WORKING BY THE WATER', 'Label')
    s.put_para(X0, 309, 196, 'From the foot of the stair, daylight falls from high openings past the mezzanine edge. Beside the glass screens of the consultation room, a designer points to drawings on a large screen. Past the worktables, the long bay window opens onto the promenade and the water.', 'Body')
    return s

def review():
    out = S.packet([EXP / (n + '.pdf') for n in NAMES], EXP / 'N072-Studio-Boards.pdf'); print('combined', out)
    jsx = (HERE / 'Open-local.jsx').read_text() if (HERE / 'Open-local.jsx').exists() else None
    if jsx: (PKG / 'Open-local.jsx').write_text(jsx)
    (PKG / 'Readme.txt').write_text('N072 Studio boards, Production 3.2 B2.1. Extract the whole folder. Open each IDML in InDesign (the placed renders and vector overlays are in ./Links, linked relatively), or run Open-local.jsx from the Scripts panel: it binds every graphic to ./Links, saves INDD beside the IDML, exports PDF and writes check.txt. Fonts: Changeling Neo Regular and Arial (not supplied). Annotations on the drawings are inside the linked vector PDFs; titles, captions and descriptions are live text in named paragraph styles.')
    z = OUT / 'N072-Studio-package.zip'; tmpz = S.TMP / z.name
    with zipfile.ZipFile(tmpz, 'w', zipfile.ZIP_DEFLATED) as zz:
        for f in sorted(PKG.rglob('*')):
            if f.is_file() and (f.suffix.lower() in ('.idml', '.indd', '.jsx', '.txt') or f.parent.name == 'Links') and not f.name.endswith('-indesign.pdf') and f.name != 'check.txt':
                zz.write(f, 'N072-Studio/' + str(f.relative_to(PKG)).replace('\\', '/'))
    S.put(tmpz, z)
    with zipfile.ZipFile(z) as zz: assert zz.testzip() is None; print('package', z.name, len(zz.namelist()), 'files')

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'; png = 'nopng' not in sys.argv
    if which == 'review': review(); sys.exit()
    for n, f in (('1', sheet1), ('2', sheet2), ('3', sheet3)):
        if which in (n, 'all'):
            r = f().write(png)['report']; print(r['sheet'], r['checks'], r['rasterPpi'])
