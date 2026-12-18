import sys, json, shutil, re, zipfile
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/presentation')); sys.path.insert(0, str(HERE))
import sheet as S, idml
from assembly import OUT,TMP,S as study
S.TMP=TMP/"sheetbuild";S.TMP.mkdir(exist_ok=True)
routes=json.loads((OUT/'evidence/routes.json').read_bytes())
STD = json.loads(((HERE.parent/'b2-1') / 'standards-b21.json').read_text()); S.STD['styles'].clear(); S.STD['styles'].update(STD['styles'])   # in memory only
W_, L_, ICE, BLUE, MID, CYAN, TEAL, DARK, DEEP, GOLD = S.STD['palette']
PKG = ROOT / 'tmp/s015-review/package'; LINKS = PKG / 'Links'; LINKS.mkdir(parents=True, exist_ok=True)
EXP = OUT / 'sheets'; EXP.mkdir(parents=True, exist_ok=True)
AN=11;SC=10
NAMES=['S015-01-Plan','S015-02-Section','S015-03-Handoff']
HEADER='THE INTERFACE     /     SOUTHERN CLUSTER     /     S015'
class Board(S.Sheet):
    def __init__(self, name, rest):
        super().__init__('packet', name, 's015-unused'); self.dir = PKG
        self.title('SOUTHERN CORNER', rest); self.footer(); self.put_text(1548, 51.5, HEADER, 'Header', align=2, width=440)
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


def drawing(s,key,x,y,k,annotate):
    data=json.loads((TMP/(key+'.json')).read_bytes())
    w,h=data['w']*k,data['d']*k
    s.image(TMP/(key+'.png'),x,y,w=w)
    def overlay(c):
        # Full scale triangle intersection segments, vector paths grouped by pen.
        pens={}
        for tag,a,b in data['segments']:
            pen=('#338CAB',.85) if tag in ('glass','ice') else ('#101317',.72) if tag in ('wall','partition','floor','roof','retained','terrazzo') else ('#2e3439',.34)
            pens.setdefault(pen,[]).append((a,b))
        for (col,width),arr in pens.items():
            for a,b in arr:c.sh.draw_line((a[0]*k,a[1]*k),(b[0]*k,b[1]*k))
            c.sh.finish(color=S.rgb(col),width=width,closePath=False)
        annotate(c)
    s.diagram(key,x,y,w,h,overlay)
def tag(c,xy,text,color=W_,size=11):
    c.label(xy[0],xy[1]+size*.34,text,size,color,'#101317',1,3.2)
def call(c,p,dx,dy,txt,col=W_):
    a,b=p;q=a+dx,b+dy
    c.line([p,q],'#111417',1.65);c.line([p,q],col,.62)
    c.line([(a+2.1*np.cos(t),b+2.1*np.sin(t)) for t in np.linspace(0,2*np.pi,21)],'#121416',.45,close=True,fill=col)
    tag(c,q,txt,col)
def caption(s,x,y,w,heading,body):
    s.put_text(x,y,heading,'Label')
    s.put_para(x,y+20,w,body,'Body')
def bar(s,k,x,y):
    s.diagram('scale'+str(x),x,y,20*k+50,26,lambda c:scalebar(c,10,8,k,10))
def locator(c,P):
    v=json.loads((OUT/'evidence/Cameras.json').read_text())['cameras']['L']
    u=np.array(v['eye'])[::2];d=np.array(v['at'])[::2]-u;d/=np.linalg.norm(d)
    for angle in [-36.5,36.5]:
        a=np.radians(angle)
        ray=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]])@d
        c.line([P(*u),P(*(u+18*ray))],'#16252C',.7,[3,2])
    arrow(c,P(*u),P(*(u+10*d)),'#122C35',1.6)
    tag(c,P(*u),'03',GOLD,10.5)
def plan():
    from draw import runs
    from shapely.ops import unary_union
    from shapely.geometry import Polygon
    s=Board(NAMES[0],' - GROUND PLAN')
    s.put_text(36,92,'01     /     HEALTHCARE AND MANUFACTURING     /     GROUND FLOOR     +1.19 FT','Label')
    s.put_text(1050,92,'UPPER GALLERY     +30.65 FT','Label')
    def lower(c):
        P=lambda x,z:((x-1080)*4.5,(z+2518)*4.5)
        for door in ['S1','S2']:
            x,z=routes['ground'][door]['q'][-1];a=P(x,z)
            b=P(x-8,z-2.3)
            arrow(c,a,b,'#212025',1.7);tag(c,(b[0]-22,b[1]-2),door+' exit',GOLD)
        call(c,P(1166.8,-2495.3),-90,-53,'Family consultation')
        call(c,P(1216.55,-2455.46),-22,59,'Device review')
        call(c,P(1235.62,-2459.66),46,43,'Glazed handoff')
        call(c,P(1164,-2487),-63,24,'Lift')
        call(c,P(1126,-2417),-46,-51,'F2')
        call(c,P(1150,-2453),-35,-46,'F1')
        tag(c,P(1213,-2500),'S-05   Design Studios')
        tag(c,P(1149,-2475),'S-04   Fabrication')
        tag(c,P(1236,-2414),'Public terraces')
        for j,(o,u,l) in enumerate(runs):
            a,b=P(*o),P(*(o+u*l))
            c.line([a,b],'#18191D',1.45);c.line([a,b],W_,.74,[6,3])
            mark(c,*(a if not j else b),'A',np.array([u[1],-u[0]]))
        c.line([P(1149,-2493.55),P(1198,-2493.55)],'#202126',1.4)
        c.line([P(1149,-2493.55),P(1198,-2493.55)],W_,.64,[6,3])
        for x in [1149,1198]:mark(c,*P(x,-2493.55),'B',(0,-1))
        ring=unary_union([Polygon(t) for t in study['field']])
        c.line([P(*v) for v in ring.exterior.coords],GOLD,1.8)
        u=np.array([np.cos(np.deg2rad(99)),np.sin(np.deg2rad(99))])
        c.line([P(*(np.array([1270,-2475])+q*u)) for q in (-34,30)],'#F5ECD5',2)
        c.line([P(*(np.array([1270,-2475])+q*u)) for q in (-34,30)],'#111111',1.1,[7,2])
        tag(c,P(1275,-2509),'99° cut',GOLD)
        call(c,P(1270,-2475),31,-67,'Outdoor field',GOLD)
        locator(c,P)
    drawing(s,'ground',36,105,4.5,lower)
    def upper(c):
        P=lambda x,z:((x-1096)*3.375,(z+2514)*3.375)
        call(c,P(1178,-2496.5),-98,-25,'S-06   Inspection')
        call(c,P(1143,-2442),-58,-34,'F1')
        call(c,P(1119,-2406),68,31,'F2')
        call(c,P(1163,-2485),73,42,'Lift')
        tag(c,P(1186,-2413),'Planted edge')
    drawing(s,'upper',1083,105,3.375,upper)
    bar(s,4.5,38,707);s.put_text(198,723,'1/16 in = 1 ft     /     A   Folded stair cut     B   Consultation and inspection     03   Camera','Caption')
    bar(s,3.375,1050,540);s.put_text(1180,554,'3/64 in = 1 ft','Caption')
    caption(s,1050,592,227,'HEALTHCARE','At the glass counter, a family can watch a sample change hands. A screened room farther along the gallery gives them a place to talk in private.')
    caption(s,1305,592,240,'MANUFACTURING','A technician checks the prototype on the upper floor. Staff bring the case to the handoff counter so visitors can stay outside the fabrication hall.')
    return s
def section():
    s=Board(NAMES[1],' - OCCUPIED SECTION')
    s.put_text(36,91,'02     /     A     HEALTHCARE AND MANUFACTURING     /     F1 STAIR UNFOLDED AT THE TURN','Label')
    s.put_text(821,91,'B     /     FAMILY ROOM AND INSPECTION','Label')
    def first(c):
        call(c,(30,258),58,-65,'Garden edge')
        tag(c,(231,161),'Upper gallery')
        tag(c,(144,404),'Fabrication hall')
        call(c,(240,488),-27,-87,'Lower flight')
        tag(c,(81,554),'+1.19 ft',GOLD)
    def second(c):
        call(c,(167,339),-95,-36,'Return flight')
        call(c,(245,282),14,-54,'Upper landing')
        call(c,(8,412),85,31,'+16.20 ft   Turn',GOLD)
        tag(c,(305,303),'+30.65 ft',GOLD)
    def occupied(c):
        call(c,(246,244),-62,-59,'Prototype inspection')
        call(c,(163,515),-66,-68,'Family consultation')
        call(c,(200,515),61,-54,'Privacy screen')
    drawing(s,'flight0',36,103,9,first)
    drawing(s,'flight1',405,103,9,second)
    drawing(s,'bench',821,103,9,occupied)
    s.diagram('fold',393,165,12,441,lambda c:c.line([(5,0),(5,440)],GOLD,.72,[4,5]))
    caption(s,1300,160,235,'A    TWO FLIGHTS','The stair climbs above the fabrication benches, turns at the intermediate landing and returns to the upper gallery. The gold line marks the fold in this drawing.')
    caption(s,1300,330,235,'B    A QUIET PLACE BELOW','A screen shields the family table from passing visitors. On the floor above, a technician compares a new device with the sample held in the jig.')
    caption(s,1300,502,235,'READING THE SECTION','Dark outlines trace material at the cut. Lighter surfaces show the space beyond. Both views use the same scale.')
    bar(s,9,36,701);s.put_text(278,717,'1/8 in = 1 ft     /     Equal horizontal and vertical scales','Caption')
    s.put_text(821,717,'Cut locations appear on the ground plan.','Caption')
    return s
def perspective():
    s=Board(NAMES[2],' - SAMPLE DESK')
    s.put_text(36,92,'03     /     HEALTHCARE AND MANUFACTURING     /     FROM THE GALLERY','Label')
    s.image(OUT/'illustrations/S015-Handoff.png',36,106,w=1296)
    s.put_text(1353,119,'GROUND FLOOR','Label')
    drawing(s,'key',1353,136,3.45,lambda c:locator(c,lambda x,z:((x-1202)*3.45,(z+2486)*3.45)))
    bar(s,3.45,1353,310)
    caption(s,1353,371,194,'AT THE COUNTER','A designer and a technician compare the small device with its recorded dimensions. Behind the glass, the work stays visible from the public gallery.')
    caption(s,1353,531,194,'THE NEXT SAMPLE','A cart carries closed cases to the side of the bench. The next bay gives the family and designer a place to test the fit together.')
    s.put_para(36,694,1190,'At eye level, the two timber-lined bays frame a short sequence from receiving a prototype to reviewing it with a visitor.','Body')
    return s
if __name__=='__main__':
    for i,f in enumerate([plan,section,perspective],1):
        if len(sys.argv)==1 or str(i) in sys.argv:
            s=f();s.write();print(s.name,flush=True)
    if all((EXP/(n+'.pdf')).exists() for n in NAMES):S.packet([EXP/(n+'.pdf') for n in NAMES],EXP/'S015-Boards.pdf')
