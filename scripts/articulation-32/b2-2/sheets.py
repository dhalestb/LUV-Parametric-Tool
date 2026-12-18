"""B2.2 / N072 presentation sheets on the 22 x 11 in master, after N072-Studio-Boards.pdf (presentation reference):
  01 ground plan, 02 studio section, 03 inside the studio.   python -B sheets.py [1|2|3|all] [nopng] | review
Working InDesign package: tmp/b2-2/package (IDML + Links). Exports: production-3.2/v1/b2-2/sheets.
Presentation rule (B2.2): no analysis overlays, route tests, test codes or production history on the sheets; those stay in the technical record."""
import sys, json, shutil, re, zipfile
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/presentation')); sys.path.insert(0, str(HERE))
import sheet as S, idml
import studio
S.TMP=studio.TMP/"sheetbuild"; S.TMP.mkdir(exist_ok=True)
import model as Mo
from model import GROUND, MEZZ, OUT
import drawing as D

STD = json.loads((studio.PREV / 'standards-b21.json').read_text()); S.STD['styles'].clear(); S.STD['styles'].update(STD['styles'])   # in memory only
W_, L_, ICE, BLUE, MID, CYAN, TEAL, DARK, DEEP, GOLD = S.STD['palette']
PKG = ROOT / 'tmp/b2-2/package'; LINKS = PKG / 'Links'; LINKS.mkdir(parents=True, exist_ok=True)
EXP = OUT / 'sheets'; EXP.mkdir(parents=True, exist_ok=True)
ILL = OUT / 'illustrations'; V = json.loads((OUT / 'Vectors.json').read_text()); CK = json.loads((OUT / 'Checks.json').read_text()); DR = json.loads((OUT / 'Drawings.json').read_text())
AN = STD['annotationPt']; SC = STD['scaleLabelPt']; INK = '#111111'; GROUNDFILL = '#3A3C3E'
NAMES = ['N072-01-Ground-Plan', 'N072-02-Studio-Section', 'N072-03-Inside-the-Studio']
HEADER = 'THE INTERFACE     /     NORTHERN CLUSTER     /     WATERFRONT STUDIO     /     N072'

class Board(S.Sheet):
    def __init__(self, name, rest):
        super().__init__('packet', name, 'b2-2-unused'); self.dir = PKG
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
def walls(c,P,small=False):
    for ring in V['washroom']:
        c.line([P(*p) for p in ring],INK,.5,close=True,fill=W_)
    segs(c,V['plan-ground'],P,{'thin':('#48443D',.35,None),'cut':(INK,.48 if small else .72,None),'glass':(ICE,.5 if small else .68,None)})
    for door in V['doors']:
        h,t,o=[np.array(door[n]) for n in ('hinge','tip','opposite')]
        r=np.linalg.norm(t-h)
        a,b=[np.arctan2(*(p-h)[::-1]) for p in (o,t)]
        delta=(b-a+np.pi)%(2*np.pi)-np.pi
        arc=[P(*(h+r*np.array([np.cos(u),np.sin(u)]))) for u in np.linspace(a,a+delta,32)]
        c.line(arc,W_,1.35)
        c.line(arc,INK,.55 if small else .75,[2,1.5])
        c.line([P(*h),P(*t)],INK,1.9 if small else 2.5)
        c.line([P(*h),P(*t)],W_,.85 if small else 1.15)

def legend(c,full=False):
    if full:
        c.rect(0,7,19,6,W_)
        c.text(26,14,'Cut wall or slab',10.5,W_)
    x=126 if full else 2
    c.rect(x,4,6,12,None,ICE,.7)
    c.text(x+14,14,'Glazing at cut',10.5,W_)
    if full:
        for x,n,name,color in [(234,1,'Retained ground',GROUNDFILL),(369,-1,'Seawall','#80858A'),(460,0,'Water',DEEP)]:
            c.rect(x,5,18,10,color)
            if n:
                for i in (0,4,8,12):
                    c.line([(x+i,10+n*5),(x+i+6,10-n*5)],L_,.42)
            else:c.line([(x,5),(x+18,5)],BLUE,.8)
            c.text(x+25,14,name,10.5,W_)

def shore(c,P,left,right,bottom):
    _,sx,sy,wall,cap,edge,tide,_=V['waterfrontA']['station']
    def top(x):
        return sy+(cap-sy)*max(0,(x-sx)/(wall-sx))
    for a,b,h1,h2,fill,stride,ink,sign in [
        (left,sx,sy,sy,GROUNDFILL,8,'#68696B',1),
        (sx,wall,sy,cap,GROUNDFILL,8,'#68696B',1),
        (wall,edge,cap,cap,'#777C80',5,L_,-1),
        (edge,right,tide,tide,DEEP,0,BLUE,0)]:
        poly=[P(a,h1),P(b,h2),P(b,bottom),P(a,bottom)]
        c.line(poly,None,0,close=True,fill=fill)
        if stride:
            from shapely.geometry import LineString,Polygon
            shape=Polygon(poly);x,y,w,h=shape.bounds
            for i in np.arange(x-(h-y),w+(h-y),stride):
                l=shape.intersection(LineString([(i,h),(i+sign*(h-y),y)]))
                if l.length>.1:c.line(list(l.coords),ink,.36)
        else:
            x,y=poly[0]
            for j in range(3):
                c.line([(x+2+j*2,y+2.3+j*2.6),(x+17+3*j,y+2.3+j*2.6)],BLUE,.4)
    c.line([P(left,sy),P(sx,sy),P(wall,cap),P(edge,cap),P(edge,bottom)],W_,1.1)
    c.line([P(wall,cap),P(wall,bottom)],W_,.9)
    c.line([P(left,top(left)-.24),P(sx,sy-.24),P(wall,cap-.24)],W_,.46)
    c.line([P(edge,tide),P(right,tide)],BLUE,.8)

def sheet1():
    s = Board(NAMES[0], ' - GROUND PLAN')
    q = D.PLAN; k = 9.0; ox, oy = 36.0, 104.0; Wd, Hd = (q['z1'] - q['z0']) * k, (q['x1'] - q['x0']) * k
    s.put_text(36, 94, 'WORK AND CONSULTATION     /     1/8 IN = 1 FT', 'Label')
    s.image(ILL / 'N072-plan-ground.png', ox, oy, w=Wd)
    P = lambda x, z: ((q['z1'] - z) * k, (x - q['x0']) * k)
    def over(c):
        walls(c,P)
        for ring in V['mezzFloor']: c.line([P(*p) for p in ring], '#5E5A52', .6, [5, 3], close=True)   # edge of the mezzanine above
        r0 = np.array(V['mezzFloor'][0]); j = int(np.argmin(np.hypot(r0[:, 0] - 1284.5, r0[:, 1] + 2011.0))); u_, v_ = P(*r0[j])
        c.text(u_ + 6, v_ + 13, 'Edge of mezzanine above', 10, '#3A372F', 0)
        below, above = treads(c, P, GROUND + 4.0, INK, '#5E5A52')
        sx0, sx1 = V['treads'][0][0], V['treads'][0][1]; zf, zh = V['treads'][0][3], V['treads'][-1][2]
        arrow(c, P((sx0 + sx1) / 2, zf - .25), P((sx0 + sx1) / 2, zh + .2), INK, 1.0, 6)
        c.text(*P(sx1 + 2.4, (zf + zh) / 2 + 4.2), 'To mezzanine', AN, INK, 0)
        # exits: N4 at the actual door, outward; N3 off the plan along the route north of the stair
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
    s.diagram('legend',880,80,123,21,legend)
    s.diagram('plan', ox, oy, Wd, Hd, over)
    # mezzanine
    X0 = 1040.0; s.put_text(X0, 94, 'MEZZANINE     /     1/16 IN = 1 FT', 'Label')
    m = D.MEZZP; km = 4.5; mw, mh = (m['z1'] - m['z0']) * km, (m['x1'] - m['x0']) * km
    s.image(ILL / 'N072-plan-mezzanine.png', X0, 104, w=mw)
    Pm = lambda x, z: ((m['z1'] - z) * km, (x - m['x0']) * km)
    def mover(c):
        segs(c, V['plan-mezz'], Pm, {'cut': (INK,.46,None),'thin':('#46413B',.32,None),'glass': (ICE,.55,None)})
        for ring in V['mezzFloor']: c.line([Pm(*p) for p in ring], W_, .8, close=True)     # open edge of the mezzanine
        for x0, x1, z0, z1, y in V['treads']: c.line([Pm(x0, z0), Pm(x1, z0), Pm(x1, z1), Pm(x0, z1)], W_, .4, close=True)
        sx = (V['treads'][0][0] + V['treads'][0][1]) / 2; arrow(c, Pm(sx, V['treads'][-1][2] + .2), Pm(sx, V['treads'][0][3] - .3), W_, .9, 5)
        c.label(*Pm(V['treads'][0][1] + 3.4, (V['treads'][0][3] + V['treads'][-1][2]) / 2), 'To ground floor', 10, W_)
    s.diagram('mezzanine', X0, 104, mw, mh, mover)
    s.put_para(X0, 410, 490, 'The mezzanine follows the curved wall, with desks at either end. From the top of the stair, designers look down into the studio.', 'Body')
    s.put_text(X0, 458, 'EVENING GATHERING     /     1/16 IN = 1 FT', 'Label')
    e = DR['N072-plan-evening']; ew = (e['window'][3] - e['window'][2]) * 4.5
    w_, h_ = s.image(ILL / 'N072-plan-evening.png', X0, 468, w=ew)
    Pe=lambda x,z:((e['window'][3]-z)*4.5,(x-e['window'][0])*4.5)
    s.diagram('evening',X0,468,w_,h_,lambda c:walls(c,Pe,True))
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
    _,sx,sy,wx,cap,edge,tide,_=V['waterfrontA']['station']
    s.diagram('key',1027,80,521,21,lambda c:legend(c,True))
    def over(c):
        shore(c,P,q['x0'],q['x1'],q['y0'])
        segs(c,V['sectionA'],P,{'thin':(L_,.45,None),'cut':(W_,1.45,None),'glass':(ICE,.63,None)})
        for y,t in ((20.6,'Roof'),(MEZZ,'Mezzanine'),(GROUND,'Ground floor')):
            c.line([P(1300,y),P(1323,y)],L_,.5,[2,3])
            c.text(*P(1311,y+.52),t,AN,W_,1)
        c.text(*P(1312,5.65),'Bay-facing windows',AN,W_,1)
        c.line([P(1300.4,6.05),P(1295.8,6.05),P(1293.8,5.05),P(1280.627,5.05)],L_,.62)
        c.text(*P(1290,27.2),'Consultation ceiling',AN,W_,1)
        c.line([P(1290,26.5),P(1290,25.4),P(1271.5,25.4),P(1271.5,9.753)],L_,.62)
        c.rect(*P(1271.5-.16,9.913),2.88,2.88,W_)
        c.text(*P(1346,2.05),'Waterfront promenade',AN,W_,1)
        c.text(*P(1370,5.14),'Seawall',AN,W_,2)
        c.line([P(1370.6,5.5),P((wx+edge)/2,5.5),P((wx+edge)/2,cap)],W_,.55)
        c.text(*P((q['x1']+edge)/2,tide+.83),'Bay',AN,BLUE,1)
        c.rect(3,Hd-35,214,34,GROUNDFILL)
        scalebar(c,13.5,Hd-26,k)
    s.diagram('section-A',ox,oy,Wd,Hd,over)
    # section B
    st = D.STAIR; kb = 9.0; bw, bh = (st['z1'] - st['z0']) * kb, (st['y1'] - st['y0']) * kb; bx, by = 36.0, 534.0
    s.put_text(36, 523, 'SECTION B     /     STAIR TO THE MEZZANINE     /     1/8 IN = 1 FT', 'Label')
    s.image(ILL / 'N072-section-B-stair.png', bx, by, w=DR['N072-section-B-stair']['px'][0] / D.PPF * kb)
    Pb = lambda z, y: ((z - st['z0']) * kb, (st['y1'] - y) * kb)
    def bover(c):
        y=Pb(0,sy)[1]
        c.rect(0,y,bw,bh-y,GROUNDFILL)
        c.line([(0,y),(bw,y)],W_,.9)
        for x in np.arange(0,bw-15,8):c.line([(x,bh),(x+bh-y,y)],'#696A6B',.36)
        segs(c, V['sectionB'], Pb, {'thin': (L_, .45, None), 'glass': (ICE, .6, None), 'cut': (W_, 1.4, None)})
        za = -1978.6; a, b = Pb(za, GROUND), Pb(za, MEZZ); c.line([a, b], GOLD, .7)
        for p_ in (a, b): c.line([(p_[0] - 3, p_[1]), (p_[0] + 3, p_[1])], GOLD, .7)
        c.label(a[0] + 5, (a[1] + b[1]) / 2 + 4, '9 ft 3 in', AN, GOLD, align=0)
    s.diagram('section-B', bx, by, bw, bh, bover)
    s.put_text(378, 562, 'TWO LEVELS OF WORKSPACE', 'Label')
    y=s.put_para(378,585,390,'A straight stair connects the worktables to the mezzanine. The opening beside the stair gives designers on the upper level a view into the studio below.','Body')
    s.put_para(378,y+16,385,'At the bay windows, a separate ceiling lowers the scale of the consultation room. Glass screens keep the meeting table in view from the studio.','Body')
    kd=27.0
    dx0,dx1,dy0,dy1=wx-10.65,edge+2.2,-3.9,3.0
    Pd=lambda x,y:((x-dx0)*kd,(dy1-y)*kd)
    s.put_text(809,523,'WATERFRONT EDGE     /     3/8 IN = 1 FT','Label')
    def detail(c):
        shore(c,Pd,dx0,dx1,dy0)
        for x,t,y in [(dx0+3.8,'Promenade paving',sy),((wx+edge)/2,'Seawall',cap)]:
            c.text(*Pd(x,1.82),t,AN,W_,1)
            c.line([Pd(x,1.55),Pd(x,y+.09)],W_,.55)
        c.label(*Pd((dx0+wx)/2,-1.73),'Retained ground',AN,W_,GROUNDFILL,pad=5)
        c.text(*Pd(edge+1.1,tide+.5),'Bay',AN,BLUE,1)
    s.diagram('waterfront-edge',809,552,(dx1-dx0)*kd,(dy1-dy0)*kd,detail)
    s.put_text(1259,562,"AT THE WATER'S EDGE",'Label')
    s.put_para(1259,585,280,'The seawall holds back the ground beneath the promenade. The paving meets the wall, giving visitors a continuous walk between the studio windows and the bay.','Body')
    def scale(c):
        c.line([(6,9),(114,9)],W_,.8)
        for x,t in [(6,'0'),(60,'2'),(114,'4 ft')]:
            c.line([(x,5),(x,9)],W_,.7)
            c.text(x,22,t,SC,W_,1)
    s.diagram('scale',1253,706,133,30,scale)
    return s

def sheet3():
    s = Board(NAMES[2], ' - INSIDE THE STUDIO')
    s.put_text(36, 94, 'FROM THE STAIR TOWARD THE BAY', 'Label')
    w, h = s.image(ILL / 'N072-view-toward-bay.png', 36, 104, w=1296)
    X0 = 1352.0; s.put_text(X0, 118, 'GROUND FLOOR', 'Label')
    q = D.PLAN; kx = dict(x0=1242.0, x1=1300.0, z0=-2030.0, z1=-1940.0); k = 193.5 / (kx['z1'] - kx['z0']); ppf = DR['N072-plan-ground']['pxPerFt']
    crop = (int(round((q['z1'] - kx['z1']) * ppf)), int(round((kx['x0'] - q['x0']) * ppf)), int(round((q['z1'] - kx['z0']) * ppf)), int(round((kx['x1'] - q['x0']) * ppf)))
    kw, kh = s.image(ILL / 'N072-plan-ground.png', X0, 128, w=193.5, crop=crop)
    P = lambda x, z: ((kx['z1'] - z) * k, (x - kx['x0']) * k)
    meta=json.loads((OUT/'evidence/Cameras.json').read_text()); v=e=meta['cameras'][meta['selected']]; hf = np.radians(e['fovHorizontalDeg']) / 2
    def key(c):
        ex, ez = v['eye'][0], v['eye'][2]; d = np.array([v['at'][0] - ex, v['at'][2] - ez]); d /= np.linalg.norm(d)
        rot = lambda a: np.array([d[0] * np.cos(a) - d[1] * np.sin(a), d[0] * np.sin(a) + d[1] * np.cos(a)])
        for a in (-hf, hf): c.line([P(ex, ez), P(*(np.array([ex, ez]) + rot(a) * 24))], '#000000', .5, [2, 1.5])
        arrow(c, P(ex, ez), P(*(np.array([ex, ez]) + d * 22)), '#000000', 1.3, 6)
        c.line([(P(ex, ez)[0] + 3.2 * np.cos(t), P(ex, ez)[1] + 3.2 * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 17)], '#000000', .8, close=True, fill=GOLD)
    s.diagram('key', X0, 128, kw, kh, key)
    s.put_text(X0, 284, 'WORKING BY THE WATER', 'Label')
    s.put_para(X0, 309, 196, 'From the stair, the mezzanine edge frames a view of the client meeting. Light from the high windows falls across the steps. Beyond the shared worktables, a long window looks out over the promenade to the bay.', 'Body')
    return s

def review():
    out = S.packet([EXP / (n + '.pdf') for n in NAMES], EXP / 'N072-Studio-Boards.pdf'); print('combined', out)
    jsx = (studio.PREV / 'Open-local.jsx').read_text() if (studio.PREV / 'Open-local.jsx').exists() else None
    if jsx: (PKG / 'Open-local.jsx').write_text(jsx)
    (PKG / 'Readme.txt').write_text('N072 Studio boards, Production 3.2 B2.2. Extract the whole folder. Open each IDML in InDesign (the placed renders and vector overlays are in ./Links, linked relatively), or run Open-local.jsx from the Scripts panel: it binds every graphic to ./Links, saves INDD beside the IDML, exports PDF and writes check.txt. Fonts: Changeling Neo Regular and Arial (not supplied). Annotations on the drawings are inside the linked vector PDFs; titles, captions and descriptions are live text in named paragraph styles.')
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
