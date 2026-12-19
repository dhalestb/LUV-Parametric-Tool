"""Build the wide Exchange Court board from the reference PDF and the two saved sites.
Run from the project root with Python, reportlab and pypdf. Pass the reference PDF as argv[1].
"""
import gzip
import json
import sys
from io import BytesIO
from pathlib import Path

from pypdf import PdfReader, PdfWriter, Transformation
from pypdf.generic import DecodedStreamObject, NameObject, DictionaryObject
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor

root = Path("public/architectural-articulation/production-3.2/v1")
land = json.loads((root / "Landscape.json").read_text("utf8"))
out = Path("output/pdf/Stepped-Amphitheater-Miami-Site.pdf")
out.parent.mkdir(parents=True, exist_ok=True)
W, H = 2469, 720
buffer = BytesIO()
c = Canvas(buffer, pagesize=(3*W, 3*H), pageCompression=1)
c.scale(3,3)
for name, filename in [('A','arial'),('B','arialbd')]:
    pdfmetrics.registerFont(TTFont(name, f'C:/Windows/Fonts/{filename}.ttf'))
white, gold, pale, gray, black = '#F7F6F5','#D6AD4F','#9BD5E4','#B9BEC6','#000000'
line = '#545C61'
blues = ['#042D3C','#06445C','#075775','#0E6F92','#1293C2','#43A9CF','#71BEDA','#9BD5E4','#C8E7EF']
def text(x,y,s,size=15,color=white,font='A',align='left',bound=None):
    if bound and pdfmetrics.stringWidth(s,font,size)>bound:
        raise ValueError(s)
    c.setFont(font,size)
    c.setFillColor(HexColor(color))
    {'left':c.drawString,'right':c.drawRightString,'center':c.drawCentredString}[align](x,H-y,s)
def path(rings,fill=None,stroke=None,width=.7,close=True,dash=()):
    p=c.beginPath()
    for ring in rings:
        if len(ring)<2: continue
        p.moveTo(ring[0][0],H-ring[0][1])
        for x,y in ring[1:]: p.lineTo(x,H-y)
        if close: p.close()
    c.setDash(dash)
    c.setLineWidth(width)
    if stroke: c.setStrokeColor(HexColor(stroke))
    if fill: c.setFillColor(HexColor(fill))
    c.drawPath(p,fill=int(bool(fill)),stroke=int(bool(stroke)),fillMode=0)
    c.setDash([])
def rule(x,y,u,v,color=line,w=.8,dash=()):
    path([[(x,y),(u,v)]],None,color,w,False,dash)
def rect(x,y,w,h,fill):
    c.setFillColor(HexColor(fill)); c.rect(x,H-y-h,w,h,stroke=0,fill=1)
def dot(x,y,r,color):
    c.setFillColor(HexColor(color));c.circle(x,H-y,r,fill=1,stroke=0)
def label(x,y,s,color=white,size=14):
    w=pdfmetrics.stringWidth(s,'B',size)
    rect(x-w/2-6,y-size,w+12,size+5,black)
    text(x,y,s,size,color,'B','center')
def clip(x,y,w,h):
    c.saveState(); p=c.beginPath();p.rect(x,H-y-h,w,h);c.clipPath(p,stroke=0)
def heading(x,end,number,title):
    text(x,125,number,18,gold,'B')
    text(x+38,125,title,21,white,'A')
    rule(x,138,end,138)
def section(x,y,s):
    text(x,y,s,13,gold,'B')
def local(origin,scale):
    return lambda p:(origin[0]+(p[1]+2518)*scale, origin[1]+(p[0]-1060)*scale)
def draw(rings,project,*args):
    path([[project(p) for p in ring] for ring in rings],*args)
clusters={}
for name,source in land['source'].items():
    prefix=source['savedCluster'][:8]
    d=json.loads(gzip.decompress(Path('public/approved-miami-clusters',prefix+'.json.gz').read_bytes()))
    assert d['orientation']['id']==source['savedCluster']
    zone=next(z for z in d['reference']['site']['zones'] if z['id']==d['reference']['zoneId'])
    layers=d['design']['architecture']['planLayers']
    letters=[o['mesh'] for o in d['orientation']['components'] if o['id'].startswith('vertical-walls/')]
    assert len(letters)==source['sourceLetters']
    clusters[name]=zone['polygon'],layers,letters
def banks(name,project,detail=False):
    zone,layers,letters=clusters[name]
    if not detail:
        draw([zone],project,'#08161C','#819097',1)
        for layer in layers:
            if layer['typology']=='vertical-walls':continue
            if layer['typology']=='linear-edge-gallery' and 'wall-' in layer['name']:continue
            draw(layer['contours'],project,None,'#253B46',.38)
    src=land['source'][name]
    draw(src['territory'],project,blues[0],pale,.7)
    for layer in layers:
        if layer['typology']!='vertical-walls' or 'performance' in layer['name']:continue
        bank=round((layer['top']-src['platformThicknessFeet'])/src['bankRiseFeet'])
        draw(layer['contours'],project,blues[bank],black,.62 if detail else .48)
    draw(src['stages'],project,'#08212B',gold,.95 if detail else .45)
    for mesh in letters:
        pos,ix=mesh['positions'],mesh['indices']
        pts=[project((x,z)) for x,z in zip(pos[::3],pos[2::3])]
        for i in range(0,len(ix),3):
            path([[pts[j] for j in ix[i:i+3]]],gold,gold,.34)
    draw([land['attachment'][name]['points']],project,None,gold,5 if detail else 3.4,False)
def field():
    rect(0,0,W,H,black)
    text(2425,51,'THE INTERFACE     /     MIAMI WATERFRONT     /     STAGE A',16,gold,'B','right')
    text(43,83,'The two amphitheaters meet Exchange Court at different angles. Their lower terraces bend toward one crossing at the central drive.',19,white)
    heading(43,560,'01','THE AMPHITHEATER RULE')
    heading(613,1775,'02','FROM CLUSTER EDGE TO COURT')
    heading(1828,2425,'03','EXCHANGE COURT')
    for x in (586,1801):rule(x,109,x,666)
    rule(43,677,2425,677)
    text(43,700,'DESIGN 7    /    PROFESSOR DANIEL BOLOJAN',12,gray)
    text(2425,700,'RYLAN GRAYDON     /     DANIEL HALES     /     RYAN HODGES',12,gray,'A','right')
    text(1234,700,'STEPPED AMPHITHEATER     /     MIAMI SITE INTEGRATION',12,gray,'A','center')
def first():
    section(43,163,'NORTHERN CLUSTER    /    PLAN DETAIL')
    clip(43,177,517,193)
    proj=local((43-451*4.55,177-107*4.55),4.55)
    banks('Northern',proj,True)
    c.restoreState()
    text(44,220,'Court-facing',14,gold,'B')
    text(44,238,'edge',14,gold,'B')
    rule(89,234,127,234,gold,1.2)
    rule(127,234,162,245,gold,1.2)
    dot(162,245,2.5,gold)
    text(43,395,'The L, U and V footprints set the platform edges. Eight',16)
    text(43,416,'seating banks rise around each group of letters.',16)
    section(43,454,'BANK SECTION    /    8 FT SOURCE LETTER')
    x=50; y=586; tread=43; rise=11.8
    pts=[(x,y),(x+150,y)]
    for i in range(8):
        pts.extend([(x+150+i*tread,y-(i+1)*rise),(x+150+(i+1)*tread,y-(i+1)*rise)])
    path([pts+[(x+150+8*tread,y+10),(x,y+10)]],blues[2])
    path([pts],None,pale,1.4,False)
    rect(x+9,y-29,98,29,gold)
    text(x+58,y-10,'8 ft',14,black,'B','center')
    text(x+9,y-39,'Platform  +1.40 ft',14,white)
    text(x+494,y-8*rise-10,'Bank 8   +9.08 ft',14,white,'A','right')
    for xx in [x+150+2*tread,x+150+3*tread]:rule(xx,518,xx,543,gray,1)
    rule(x+150+2*tread,525,x+150+3*tread,525,white,1.3)
    text(x+150+2.5*tread,510,'3.5 ft tread',14,white,'A','center')
    text(43,627,'Each bank rises 12% of the 8 ft letter size, or 0.96 ft.',16)
    text(43,650,'The terrace extension keeps that rise and a 3.5 ft tread.',16)
def plan():
    project=local((636,203),1.51)
    section(613,163,'SOUTHERN CLUSTER')
    text(613,184,'8 letters   /   7,208 ft²   /   12.5% of the polygon',15,white)
    text(1775,163,'NORTHERN CLUSTER',13,gold,'B','right')
    text(1775,184,'14 letters   /   12,250 ft²   /   25% of the polygon',15,white,'A','right')
    for n in clusters:banks(n,project)
    vehicle=land['vehicle']; strip=land['strip']
    draw(vehicle['outline'],project,'#1F272B',gray,.85)
    draw(vehicle['clear'],project,None,gold,1,True,[4,4])
    draw(land['court']['rainGardens'],project,'#0B3744','#648D9B',.6)
    for i in range(5):draw(strip['regions']['k'+str(i)],project,blues[i+1],black,.5)
    draw(strip['outline'],project,None,pale,1)
    draw([vehicle['crossings'][0]['ring']],project,'#0B4356',gold,1.1)
    for ramp in strip['ramps']:draw([ramp['points']],project,None,'#B9BEC6',5,False)
    draw([strip['walk']],project,None,'#01161F',4.4,False)
    draw([strip['walk']],project,None,white,2.3,False,[7,4])
    for n in clusters:draw([land['attachment'][n]['points']],project,None,gold,3.4,False)
    for point,end,txt in [([1091,-2272],(900,209),'41.4 ft edge'),([1200,-2048],(1414,477),'58.3 ft edge'),([1143,-2126],(1315,256),'Flush crossing')]:
        x,y=project(point);tx,ty=end
        path([[(x,y),(tx,ty-5)]],None,gold,1.3,False);dot(x,y,3.4,gold);label(tx,ty,txt,gold)
    label(1228,525,'26 ft drive')
    label(1228,588,'120 ft turnaround',gray,13)
    text(1228,186,'STREET',13,gray,'B','center')
    text(1426,614,'BISCAYNE BAY',13,pale,'B','center')
    rule(1685,601,1768,601,white,1.4)
    path([[(1768,601),(1759,597),(1759,605)]],white)
    text(1677,606,'N',14,white,'B','right')
    rule(620,609,771,609,white,1.4)
    for x in (620,695.5,771):rule(x,604,x,611,white,1)
    text(620,601,'0',12);text(771,601,'100 ft',12,white,'A','right')
    rule(615,643,643,643,gold,4);text(652,648,'Source letters and court-facing edges',15)
    for i,b in enumerate(blues):rect(967+9*i,636,9,13,b)
    text(1058,648,'Low to high banks',15)
    rule(1240,643,1278,643,white,2,[6,3]);text(1286,648,'Pedestrian walk',15)
    rule(1451,643,1489,643,gold,1.5,[5,3]);text(1499,648,'2 ft guide around the drive',15)
def court():
    section(1828,163,'THE TERRACES AT THE CENTRAL DRIVE')
    c.drawImage(str(root/'illustrations/05-court-axon.png'),1828,H-475,597,298.5)
    text(1828,499,'The terraces meet 38.6 ft of the southern edge and 52.6 ft of the',16)
    text(1828,520,'northern edge. The 91.2 ft connection preserves both cluster footprints.',16)
    section(1828,552,'SCHEMATIC WALKING SECTION    /    LEVELS IN FEET')
    x=1830
    pts=[(x,591),(1910,591),(1910,601),(1946,601),(1946,611),(1995,611),(1995,621),(2042,621),(2042,631),(2211,631),(2211,621),(2258,621),(2258,611),(2307,611),(2307,601),(2343,601),(2343,591),(2423,591)]
    path([pts+[(2423,640),(1830,640)]],blues[2]);path([pts],None,pale,1.4,False)
    for u,v,y in [(1830,1910,591),(2343,2423,591)]:rect(u,y,v-u,6,blues[6])
    rect(2042,631,169,9,gold)
    text(1830,581,'T2   +5.14',14,pale,'B');text(2423,581,'T2   +5.14',14,pale,'B','right')
    text(2126,599,'26 ft crossing',15,white,'B','center')
    text(2126,620,'Court   +1.30',14,gold,'A','center')
    text(1828,661,'Each approach drops 3.84 ft to the drive. Turning and access need review.',14,gray)
if __name__ == '__main__':
    field();first();plan();court()
    c.showPage();c.save()
    page=PdfReader(buffer).pages[0]
    # Retain only the two original title runs and their embedded display typeface.
    ref=PdfReader(sys.argv[1]).pages[0]
    data=ref.get_contents().get_data()
    start=data.index(b'BT')
    # End text operators sit on their own line, unlike the word SET in the title.
    end=data.index(b'\nET',data.index(b'\nET',start)+3)+3
    stream=DecodedStreamObject();stream.set_data(data[start:end])
    ref[NameObject('/Contents')]=stream
    resources=DictionaryObject();fonts=DictionaryObject()
    fonts[NameObject('/T1_0')]=ref['/Resources']['/Font'].raw_get('/T1_0')
    resources[NameObject('/Font')]=fonts;ref[NameObject('/Resources')]=resources
    page.merge_transformed_page(ref,Transformation().translate(-36,-740).scale(3.35).translate(43*3,(H-52)*3))
    writer=PdfWriter();writer.add_page(page)
    writer.add_metadata({'/Title':'Stepped Amphitheater | Miami Site Integration','/Subject':'From the L, U and V rule to Exchange Court, Stage A'})
    writer.write(str(out))
