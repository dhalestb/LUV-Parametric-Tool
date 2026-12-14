from pathlib import Path
import sys,json,numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import source,glbio
from raster import node_raster
from PIL import Image,ImageDraw
d=source.OUT
out=d/'review'
out.mkdir(exist_ok=True)
read=lambda n:json.loads((d/(n+'.json')).read_bytes())
r=lambda n:json.loads((source.V31/(n+'.json')).read_bytes())
land=read('Landscape')
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
pdfmetrics.registerFont(TTFont('Arial',r'C:/Windows/Fonts/arial.ttf'))
rules=read('review/Rules')
gold='#D6AD4F';white='#F7F6F5';gray='#B9BEC6'
colors=['#073C52','#095775','#0E6F92','#1293C2','#43A9CF','#71BEDA','#9BD5E4','#B9BEC6','#F7F6F5']
for detail in [False,True]:
    w,h,scale,x0,z0=(556,470,72/50,1197,-2160) if detail else (384,172,72/150,1192,-2148)
    f=next(Path('public/architectural-articulation/presentation/v1/packet/links').glob('*'+('extension-plan' if detail else 'saved-banks')+'.pdf'))
    c=Canvas(str(out/f.name),pagesize=(w,h))
    def pt(x,z):return w/2-(z-z0)*scale,h/2+7-(x-x0)*scale
    def shape(rings,fill,stroke=None,width=.45,closed=True):
        p=c.beginPath()
        for ring in rings:
            if not ring:continue
            p.moveTo(*pt(*ring[0]))
            for v in ring[1:]:p.lineTo(*pt(*v))
            if closed:p.close()
        if stroke:c.setStrokeColor(HexColor(stroke))
        if fill:c.setFillColor(HexColor(fill))
        c.setLineWidth(width);c.drawPath(p,fill=int(bool(fill)),stroke=int(bool(stroke)),fillMode=0)
    def label(x,y,text,col=white,size=8,center=False):
        c.setFont('Arial',size);c.setFillColor(HexColor(col))
        (c.drawCentredString if center else c.drawString)(x,y,text)
    c.setFillColorRGB(0,0,0);c.rect(0,0,w,h,fill=1,stroke=0)
    c.saveState()
    p=c.beginPath();p.rect(0,18,w,h-18);c.clipPath(p,stroke=0)
    for name in ('Northern','Southern'):
        m=rules[name]
        shape([m['polygon']],None,gray)
        for l in m['plan']:
            k=round((l['top']-.75)/.96)
            if 'performance' not in l['name']:shape(l['contours'],colors[max(0,min(8,k))])
        shape([land['attachment'][name]['points']],None,gold,1.6,False)
    if detail:
        for k,a in land['strip']['regions'].items():shape(a,colors[int(k[1])*2])
        for lane in land['strip']['ramps']:shape([lane['points']],None,gray,5*scale,False)
        for p in land['strip']['pockets']:shape([p['ring']],'#073C52',gold)
        shape(land['vehicle']['outline'],None,gray,.65)
        for m in land['vehicle']['crossings']:shape([m['ring']],'#073C52',white)
        shape(land['court']['rainGardens'],'#095775',gray)
        for v in read('review/Connections').values():shape([[[x,z] for x,y,z in v]],None,'#71BEDA',6*scale,False)
        shape([read('review/Walk')['line']],None,gold,1.7,False)
    c.restoreState()
    def mark(x,z,text):
        a,b=pt(x,z);length=pdfmetrics.stringWidth(text,'Arial',8)
        c.setFillColorRGB(0,0,0);c.rect(a-length/2-3,b-2,length+6,11,stroke=0,fill=1)
        label(a,b,text,white,8,True)
    if detail:
        for x,z,title in [(1115,-2088,'T2  +5.14'),(1107,-2226,'T1  +3.22'),(1174,-2181,'Court  +1.30'),(1257,-2126,'26 ft drive'),(1308,-2195,'120 ft turn'),(1208,-2031,'T4'),(1118,-2296,'T4')]:mark(x,z,title)
        label(2,454,'<  N   /   -Z     STREET',gold)
        label(136,5,'Gold route    /    T4 stair connections    /    Blue court and banks    /    Gray ramps',gold)
    else:
        mark(1200,-2342,'Southern');mark(1130,-1895,'Northern')
        label(99,4,'Platform    +1.40',white)
        for j in range(9):
            c.setFillColor(HexColor(colors[j]));c.rect(166+j*15,4,15,7,stroke=0,fill=1)
        label(307,4,'+9.08    Bank 8')
    size=50 if detail else 100
    c.setStrokeColor(HexColor(white));c.setLineWidth(1);c.line(1,7,1+size*scale,7)
    label(6+size*scale,4,str(size)+' ft')
    c.showPage();c.save()
