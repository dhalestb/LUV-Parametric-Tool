import sys, json, shutil, re, zipfile
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/presentation')); sys.path.insert(0, str(HERE))
import sheet as S, idml
from assembly import OUT,TMP,S as study
S.TMP=TMP/"sheetbuild";S.TMP.mkdir(exist_ok=True)
routes=json.loads((OUT.parent/'s015/evidence/occupied.json').read_bytes())
STD = json.loads(((HERE.parent/'b2-1') / 'standards-b21.json').read_text()); S.STD['styles'].clear(); S.STD['styles'].update(STD['styles'])   # in memory only
W_, L_, ICE, BLUE, MID, CYAN, TEAL, DARK, DEEP, GOLD = S.STD['palette']
PKG = ROOT / 'tmp/s015-1/package'; LINKS = PKG / 'Links'; LINKS.mkdir(parents=True, exist_ok=True)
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

        vertical=key.startswith('flight') or key=='bench'
        for tag,rings in data['caps']:
            glass=tag in ('glass','ice')
            if not vertical and not glass:continue
            if tag=='ash' and vertical and max(p[1] for p in rings[0])<59:continue
            for ring in rings:c.sh.draw_polyline([(a*k,b*k) for a,b in ring])
            c.sh.finish(color=None,fill=S.rgb(ICE if glass else '#ffffff'),width=0,even_odd=True)
        pens={}
        for tag,a,b in data['segments']:
            pen=(ICE,.65) if tag in ('glass','ice') else ('#636362',.20) if vertical else ('#16191B',.63 if key=='main' else .3) if tag in ('wall','partition','retained') else ('#404043',.25)
            pens.setdefault(pen,[]).append((a,b))
        for (col,width),arr in pens.items():
            for a,b in arr:c.sh.draw_line((a[0]*k,a[1]*k),(b[0]*k,b[1]*k))
            c.sh.finish(color=S.rgb(col),width=width,closePath=False)
        annotate(c)
    s.diagram(key,x,y,w,h,overlay)
INK='#11161A'
def leader(c,txt,x,y,pts,col=INK,align=0):
    c.text(x,y,txt,11,col,align)
    c.line(pts,col,.58)
    a,b=pts[-1];c.line([(a+1.65*np.cos(t),b+1.65*np.sin(t)) for t in np.linspace(0,2*np.pi,16)],None,0,close=True,fill=col)
def bar(s,k,x,y):
    s.diagram('scale'+str(x),x,y,20*k+42,26,lambda c:scalebar(c,10,8,k,10))
def caption(s,x,y,w,head,body):
    s.put_text(x,y,head,'Label');s.put_para(x,y+17,w,body,'Body')
def stairs(c,P,num,k,upper=False,main=False):
    t=routes['stairs'][num]['tread']
    ctr=lambda i:np.array([t[i]['x'],t[i]['z']])
    u=ctr(26)-ctr(0);u/=np.linalg.norm(u);v=np.array([-u[1],u[0]])
    for j in [*range(54),55]:
        r=t[j];o=ctr(j);dash=(j>=27 if not upper else j<27)
        corners=[P(*(o+u*a*r['depth']/2+v*b*r['width']/2))for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        c.line(corners,'#68645B' if not upper else '#918676',.36 if main else .27,[1.6,1.4] if dash and main else None,close=True)
    delta=(.82 if main else 0)*v
    a,b,d,e=[P(*(ctr(j)+delta)) for j in (0,26,27,52)]
    if upper:a,b,d,e=e,d,b,a
    if main:
        r=P(*(ctr(53)-v*2+delta));s=P(*(ctr(53)+v*2+delta))
        c.line([a,r,s,d],INK,1.05);arrow(c,d,e,INK,1.15,7)
    else:
        arrow(c,a,b,INK if not upper else GOLD,1,5)
def plan():
    from draw import runs
    from shapely.ops import unary_union
    from shapely.geometry import Polygon
    s=Board(NAMES[0],' - GROUND PLAN')
    s.put_text(36,91,'HEALTHCARE & MANUFACTURING     /     DEVICE REVIEW AND HANDOFF     /     3/32 IN = 1 FT','Label')
    s.put_text(946,91,'GROUND FLOOR     +1.19 FT','Label')
    s.put_text(1128,91,'EXITS AND TERRACES     /     1/40 IN = 1 FT','Label')
    s.put_text(1128,385,'UPPER GALLERY     +30.65 FT     /     1/32 IN = 1 FT','Label')
    s.diagram('glass',787,78,140,18,lambda c:(c.rect(0,1,6,12,None,ICE,.65),c.text(13,12,'Glass at cut',10,W_)))
    def main(c):
        P=lambda x,z:((x-1128)*6.75,(z+2518)*6.75)
        stairs(c,P,0,6.75,main=True)
        pts=[P(*o) for o,u,l in runs]
        mid=P(*(runs[0][0]+runs[0][1]*runs[0][2]));end=P(*(runs[1][0]+runs[1][1]*runs[1][2]))
        c.line([pts[0],mid,pts[1],end],INK,.75,[5,3])
        for (o,u,l),pt in zip(runs,[pts[0],end]):mark(c,*pt,'A',(u[1],-u[0]))
        c.line([P(1149,-2493.55),P(1198,-2493.55)],INK,.64,[5,3])
        for x in [1149,1198]:mark(c,*P(x,-2493.55),'B',(0,-1))
        ring=unary_union([Polygon(t) for t in study['field']])
        assert ring.area==150
        poly=[P(*v)for v in ring.exterior.coords]
        c.line(poly,INK,2.05);c.line(poly,GOLD,1.3)
        u=np.array([np.cos(np.deg2rad(99)),np.sin(np.deg2rad(99))])
        line=[P(*(np.array([1270,-2475])+q*u))for q in (-34,30)]
        c.line(line,W_,1.65);c.line(line,INK,.77,[7,2])
        c.text(line[0][0],line[0][1]-10,'99° cut',11,GOLD,1)
        leader(c,'Outdoor study area',913,80,[(889,87),(919,122),(934,249)],W_,2)
        leader(c,'Family consultation',66,53,[(66,59),(160,59),P(1166.81,-2495.31)],W_)
        leader(c,'Lift',151,217,[(170,214),(199,214),P(1162,-2484)])
        leader(c,'Stair F1',35,417,[(35,424),(71,424),P(1145,-2451)])
        c.text(50,247,'Fabrication',11,INK)
        c.text(534,199,'Design studios',11,INK)
        leader(c,'Glazed counter',724,339,[(724,345),(749,345),P(1237,-2463)])
        leader(c,'Device review',560,502,[(586,489),(586,464),P(1215,-2452.5)])
    drawing(s,'main',36,104,6.75,main)
    def overall(c):
        P=lambda x,z:((x-1068)*1.8,(z+2518)*1.8)
        c.line([P(1128,-2518),P(1285.333,-2518),P(1285.333,-2430),P(1128,-2430)],W_,1.7,close=True)
        c.line([P(1128,-2518),P(1285.333,-2518),P(1285.333,-2430),P(1128,-2430)],INK,.58,[5,2],close=True)
        for i,n in enumerate(['S1','S2']):
            o=routes['ground'][n];a=np.array(o['q'][-1]);b=np.array(o['path'][0])
            arrow(c,P(*a),P(*b),INK,1.25,6)
            c.text(*[P(*b)[0],P(*b)[1]-10],'Exit '+n,11,GOLD,1 if i==0 else 0)
            stairs(c,P,i,1.8)
        c.text(132,115,'F1',11,INK);c.text(92,214,'F2',11,INK)
        leader(c,'Public terraces',205,182,[(238,187),(238,199),(252,213)],INK)
    drawing(s,'ground',1128,104,1.8,overall)
    def upper(c):
        P=lambda x,z:((x-1096)*2.25,(z+2514)*2.25)
        for j in range(2):stairs(c,P,j,2.25,True)
        leader(c,'Prototype inspection',2,16,[(2,22),(128,22),P(1178,-2496.5)],W_)
        c.text(94,155,'F1',11,INK);c.text(37,222,'F2',11,INK)
        leader(c,'Lift',167,84,[(163,80),(149,80),(142,65)],INK)
        leader(c,'Planted edge',207,231,[(207,217),P(1182,-2439)],W_)
    drawing(s,'upper',1128,399,2.25,upper)
    bar(s,6.75,36,710);bar(s,1.8,1130,345);bar(s,2.25,1128,702)
    caption(s,234,713,424,'A FAMILY CONSULTATION','A family watches a designer check the device at the glass counter. They meet at a screened table farther along the gallery.')
    caption(s,698,713,400,'THE AMPHITHEATER EDGE','Public steps wrap around the gallery. The gold outline marks six outdoor squares that together cover 150 square feet.')
    caption(s,1411,453,137,'INSPECTION','At the upper benches, technicians check parts against a sample. A strip of planting follows the gallery wall.')
    return s
def section():
    s=Board(NAMES[1],' - OCCUPIED SECTION')
    s.put_text(36,91,'SECTION A     /     STAIR F1 FROM FABRICATION TO INSPECTION     /     1/8 IN = 1 FT','Label')
    s.put_text(957,91,'SECTION B     /     CONSULTATION AND INSPECTION     /     1/8 IN = 1 FT','Label')
    def first(c):
        leader(c,'Garden',5,137,[(5,144),(28,144),(28,228)],W_)
        leader(c,'Lower flight',328,476,[(306,462),(290,462),(276,450)],W_,2)
        c.text(18,362,'Fabrication hall',11,W_)
    def second(c):
        leader(c,'Return flight',21,309,[(21,316),(64,316),(86,370)],W_)
        leader(c,'Upper landing',203,368,[(203,354),(222,354),(239,284)],W_)
        leader(c,'Turn   +16.20 ft',74,452,[(69,445),(49,445),(11,413)],GOLD)
    def bench(c):
        leader(c,'Family table',36,472,[(36,479),(95,479),(147,519)],W_)
        leader(c,'Privacy screen',243,471,[(247,479),(212,479),(197,507)],W_)
    drawing(s,'flight0',36,104,9,first)
    drawing(s,'flight1',403.5,104,9,second)
    drawing(s,'bench',957,104,9,bench)
    def notes(c):
        c.line([(361.5,22),(361.5,540)],GOLD,.76)
        c.text(361.5,13,'Fold',11,GOLD,1)
        for y,t in [(9*(62-48.3),'Roof'),(9*(62-30.653),'Upper gallery'),(9*(62-1.185),'Ground floor')]:
            c.line([(721.5,y),(803,y)],L_,.5,[3,3])
            c.text(814,y+3,t,11,W_)
            if t!='Roof':c.text(814,y+17,'+1.19 ft' if t=='Ground floor' else '+30.65 ft',11,L_)
        leader(c,'Prototype inspection',1381,177,[(1370,174),(1233,174),(1185,245)],W_)
        leader(c,'Garden edge',1427,243,[(1418,240),(1399,240),(1350,266)],W_)
    s.diagram('datums',36,104,1512,576,notes)
    bar(s,9,36,690)
    def keys(c):
        c.rect(0,4,17,5,W_);c.text(24,10,'Section cut',10,W_)
        c.rect(104,0,5,12,None,ICE,.7);c.text(116,10,'Cut glass',10,W_)
    s.diagram('legend',45,729,208,18,keys)
    caption(s,270,696,498,'TWO FLIGHTS TO THE GALLERY','The stair turns back above the fabrication benches. The gold line unfolds the turn so both flights can be read from left to right.')
    caption(s,957,696,477,'A SCREENED PLACE TO TALK','A screen shields the family table from passing visitors. One level up, a technician compares the prototype with a sample held in a jig.')
    return s
def perspective():
    s=Board(NAMES[2],' - SAMPLE DESK')
    s.put_text(36,91,'FROM THE GALLERY TOWARD THE SAMPLE DESK','Label')
    s.image(OUT/'illustrations/S015-Handoff.png',36,104,w=1296)
    s.put_text(1353,117,'GROUND FLOOR','Label')
    def locator(c):
        v=json.loads((OUT/'evidence/Cameras.json').read_text());pose=v['cameras'][v['selected']]
        P=lambda p:((p[0]-1202)*3.45,(p[1]+2486)*3.45)
        o=np.array(pose['eye'])[::2];d=np.array(pose['at'])[::2]-o;d/=np.linalg.norm(d)
        for a in np.radians(np.array([-.5,.5])*pose['fovHorizontalDeg']):
            ray=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]])@d
            c.line([P(o),P(o+ray*24)],INK,.9,[3,2])
        arrow(c,P(o),P(o+d*10),INK,1.15,5)
        x,y=P(o);c.line([(x+3.55*np.cos(t),y+3.55*np.sin(t)) for t in np.linspace(0,2*np.pi,24)],INK,.7,close=True,fill=GOLD)
    drawing(s,'key',1353,130,3.45,locator)
    bar(s,3.45,1353,304)
    caption(s,1353,362,194,'AT THE SAMPLE DESK','Through the glass, a family can see the technician point out the sensors while the designer checks the housing against the drawing above the bench.')
    caption(s,1353,510,194,'TRYING THE FIT','In the next bay, the designer and a visitor sit side by side to try the device. The timber fins frame each bench.')
    return s
if __name__=='__main__':
    for i,f in enumerate([plan,section,perspective],1):
        if len(sys.argv)==1 or str(i) in sys.argv:
            s=f();s.write();print(s.name,flush=True)
    if all((EXP/(n+'.pdf')).exists() for n in NAMES):S.packet([EXP/(n+'.pdf') for n in NAMES],EXP/'S015-Boards.pdf')
