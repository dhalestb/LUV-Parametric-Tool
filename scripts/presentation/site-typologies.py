"""Run site-types.cjs first. Pass the original Part 3 template PDF as argv[1]."""
import importlib.util, json, sys
from io import BytesIO
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject,DecodedStreamObject

spec=importlib.util.spec_from_file_location('site',Path(__file__).with_name('stepped-site.py'))
s=importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
text,rule,rect,path,draw,section,heading,label=s.text,s.rule,s.rect,s.path,s.draw,s.section,s.heading,s.label
gold,white,black,gray,pale=s.gold,s.white,s.black,s.gray,s.pale
root=s.root
data=json.loads((root/'review/Rules.json').read_text(encoding='utf8'))
tmp=Path('tmp/site-types')
out=Path('output/Miami Site Typologies')
out.mkdir(exist_ok=True,parents=True)
template=PdfReader(sys.argv[1])
font=template.pages[0]['/Resources']['/Font']['/T1_0']
assert 'ChangelingNeo' in font['/BaseFont']
# Detail centers match the model-space windows rendered by site-types.cjs.
studies={
'vertical-walls':(
'The lower banks of both amphitheaters turn toward Exchange Court, where a single crossing connects the two clusters.',
'THE TERRACE RULE','TERRACES AT THE COURT','SEATING BANKS',
(519,134),'The letter outlines set the stage edges. Each bank follows|the one below it as the seating steps outward.',
'THREE STAGE POSITIONS','Each 8 ft letter sets a rise of 0.96 ft per bank.|Eight rises add 7.68 ft above the platform.',
'The terraces descend toward the central drive. A level crossing|links the two approaches across the 26 ft roadway.'),
'linear-edge-gallery':(
'Rows of L and V forms follow the street edge of each building. Recessed faces break the long walls into a sequence of bays.',
'THE PERIMETER RULE','TWO STREET FRONTAGES','GALLERY WALLS',
(600,50),'The outer edges of the letters trace the perimeter.|Adjacent courses shift so the joints do not line up.',
'32 LETTERS ALONG ONE LOWER EDGE','Wall faces step back by 6 in, 1 ft or 2 ft.|The deepest recesses give the facade its shadow lines.',
'Two upper enclosures rise above the northern gallery. The lower|wall follows the bend of the street between them.'),
'vertical-void-lobby':(
'Stacks of L, U and V forms carry openings through the southern building. The tallest stacks sit toward the street.',
'THE STACKING RULE','A FIELD OF VERTICAL OPENINGS','LOBBY STACKS',
(148,130),'Flat letters form floor plates. Upright letters shape the|walls around each opening.',
'FOUR STACKS ALONG THE SAME ROW','The letters overlap around a common axis.|The openings continue through successive levels.',
'The stacks rise to 60 ft on the street side and step down toward|the bay. The gaps between floor plates remain visible from above.'),
'compressed-sequential-lobby':(
'Alternating U and V forms narrow and widen the route through the southern lobby. Their changing angles shape the roof above.',
'THE SEQUENCE RULE','REPEATED LOBBY BAYS','FOLDED ROOF',
(223,178),'An L marks each end of a complete sequence. Between|them, U and V forms turn from upright to nearly flat.',
'NINE LETTERS IN ONE COMPLETE SEQUENCE','The shell follows the changing profiles of the letters.|Each bay occupies a field 20 ft deep and 20 ft high.',
'The folded roof repeats across the bays. At the outer edge, the|rows end at different lengths to follow the site boundary.'),
'linear-gallery-lobby':(
'Pairs of L and U forms turn along the southern waterfront. Each pair sets the direction of a short gallery and its roof opening.',
'THE PAIRING RULE','GALLERIES ALONG THE BAY','GALLERY SPANS',
(279,198),'A flat L forms the base of each pair. An upright U|curves across the path and frames the opening.',
'FOUR ADJACENT PAIRS','The 25 pairs sit about 8.33 ft apart along each row.|The spacing lets each span turn with the waterfront.',
'The roof slots change direction where the rows meet. Together,|the openings cover about 1,983 square feet of the roof.'),
'room-within-volume':(
'A smaller room hangs inside a taller hall. Stacked perimeter letters shape the outer wall, while upright letters enclose the room.',
'THE ENCLOSURE RULE','A ROOM INSIDE THE HALL','SUSPENDED ROOM',
(631,135),'The outer walls connect successive letter profiles.|Their changing outlines leave open space around the room.',
'SEVEN PERIMETER BAYS','Planks extend inward from the letter edges at the|second level to reach the suspended room.',
'The outer profiles widen and narrow between levels. Gaps in the|perimeter reveal the smaller enclosure inside the hall.'),
'flat-deep-plan-plate':(
'L forms trace a deep floor plate along the northern waterfront. The same letter sets the edges of the mezzanine, piers and walls.',
'THE BOUNDARY RULE','THE NORTHERN WATERFRONT','FLOOR PLATES',
(580,204),'Each L turns with the boundary. The two arms mark|the direction of the edge and its return.',
'FOUR GROUND-LEVEL GUIDES','61 letters define the ground edge and 140 define the|mezzanine. Another 86 locate piers and 464 shape walls.',
'The mezzanine follows the outer wall and leaves an opening in|the middle. A continuous roof spans the spaces below.')
}
assert set(studies)==set(data['Northern']['rules'])|set(data['Southern']['rules'])
def lines(x,y,copy,width):
    for j,line in enumerate(copy.split('|')):
        text(x,y+22*j,line,16,bound=width)
def title(page,name):
    page['/Resources']['/Font'][NameObject('/Display')]=font
    stream=DecodedStreamObject()
    ops='q BT /Display 33.5 Tf 1 0 0 1 43 668 Tm .839 .678 .31 rg ('+name.upper()+') Tj 1 1 1 rg ( - SITE RULE SET) Tj ET Q'
    for ch in name.upper()+' - SITE RULE SET':
        assert font['/Widths'][ord(ch)-font['/FirstChar']]>0,ch
    stream.set_data(page.get_contents().get_data()+b'\n'+ops.encode('ascii'))
    page[NameObject('/Contents')]=stream
def image(tag,x,y,w,h):
    s.c.drawImage(str(tmp/(key+'-'+tag+'.png')),x,720-y-h,w,h,mask='auto')
def siteplan(center):
    proj=s.local((636,203),1.51)
    for n,(zone,layers,letters) in s.clusters.items():
        draw([zone],proj,'#091C24','#77919B',.95)
        for layer in layers:
            if layer['typology']==key or 'wall-' in layer['name']: continue
            draw(layer['contours'],proj,None,'#29444E',.43)
    veh=s.land['vehicle'];strip=s.land['strip']
    draw(veh['outline'],proj,'#1F272B',gray,.9)
    draw(veh['clear'],proj,None,gold,.8,True,[4,4])
    draw(s.land['court']['rainGardens'],proj,'#0B3744','#648D9B',.6)
    for i in range(5):draw(strip['regions']['k'+str(i)],proj,s.blues[i+1] if key=='vertical-walls' else '#15323C',black,.6)
    draw(strip['outline'],proj,None,'#547581',1)
    draw([strip['walk']],proj,None,white,1.7,False,[7,4])
    image('plan',636,203,1140,420)
    x,y=636+center[0]*1.51,203+center[1]*1.51
    sc=1.51/(24 if key=='vertical-void-lobby' else 14)
    u,v=775*sc,289*sc
    path([[(x-u,y-v),(x+u,y-v),(x+u,y+v),(x-u,y+v)]],None,gold,2)
    end=x+u+50 if x<1220 else x-u-50
    corner=x+u if x<1220 else x-u
    labelY=y+v+35 if y<310 else y-v-35
    path([[(corner,y+v if y<310 else y-v),(end,labelY)]],None,gold,1.4,False)
    label(end,labelY+5,'Detail 01',gold)
    label(1228,186,'STREET',gray,13)
    label(1228,373,'Exchange Court',white,14)
    label(1228,529,'26 ft drive',gray,13)
    label(1426,614,'BISCAYNE BAY',pale,13)
    rule(1685,601,1768,601,white,1.4)
    path([[(1768,601),(1759,597),(1759,605)]],white)
    text(1677,606,'N',14,white,'B','right')
    rule(620,609,771,609,white,1.4)
    for x in (620,695.5,771):rule(x,604,x,611,white,1)
    text(620,601,'0',12);text(771,601,'100 ft',12,white,'A','right')
    path([[(614,636),(641,636),(641,649),(614,649)]],None,gold,1.7);text(652,648,'Plan detail',15)
    for i,b in enumerate(s.blues):rect(838+9*i,636,9,13,b)
    text(932,648,'Low to high surfaces',15)
    rect(1166,636,27,13,'#193843');text(1206,648,'Other typologies',15)
    rule(1462,643,1500,643,white,2,[6,3]);text(1511,648,'Pedestrian crossing',15)
pack=PdfWriter()
for index,(key,(intro,h1,h2,h3,center,cap1,ex,cap2,cap3)) in enumerate(studies.items(),1):
    info={n:data[n]['rules'][key] for n in s.clusters if key in data[n]['rules']}
    n='Northern' if 'Northern' in info else 'Southern'
    src=info[n]['source'];name=src['name']
    fname=f'{index:02d} - {name}'
    buffer=BytesIO()
    s.c=Canvas(buffer,pagesize=(7407,2160),pageCompression=1)
    s.c.scale(3,3)
    rect(0,0,2469,720,black)
    text(2425,51,'THE INTERFACE     /     MIAMI WATERFRONT     /     STAGE A',16,gold,'B','right')
    text(43,83,intro,19,bound=2350)
    heading(43,560,'01',h1)
    heading(613,1775,'02',h2)
    heading(1828,2425,'03',h3)
    for x in (586,1801):rule(x,109,x,666)
    rule(43,677,2425,677)
    text(43,700,'DESIGN 7    /    PROFESSOR DANIEL BOLOJAN',12,gray)
    text(2425,700,'RYLAN GRAYDON     /     DANIEL HALES     /     RYAN HODGES',12,gray,'A','right')
    text(1234,700,name.upper()+'     /     MIAMI SITE INTEGRATION',12,gray,'A','center')
    section(43,163,n.upper()+' CLUSTER    /    PLAN DETAIL')
    text(560,163,'SOURCE LETTERS IN GOLD',12,gold,'B','right')
    image('detail',43,177,517,193)
    lines(43,395,cap1,516)
    section(43,454,ex)
    image('letters',43,466,340,139)
    pop=info[n]['population']
    text(560,487,'CLUSTER TOTAL',13,gray,'B','right')
    for j,l in enumerate('LUV'):
        text(423,520+j*30,l,18,gold,'B')
        text(560,520+j*30,f'{pop.get(l,0):,}',19,white,'B','right')
    lines(43,627,cap2,517)
    for group,x,align in [('Southern',613,'left'),('Northern',1775,'right')]:
        text(x,163,group.upper()+' CLUSTER',13,gold,'B',align)
        if group in info:
            r=info[group]['source']
            desc=f"{r['sourceCount']:,} letters   /   {r['territoryAreaFeet2']:,.0f} ft² allocated   /   {r['allocatedPercent']:g}% of the polygon"
        else:desc='No placement in this cluster'
        text(x,184,desc,15,white if group in info else gray,'A',align)
    siteplan(center)
    section(1828,163,n.upper()+' CLUSTER    /    AXONOMETRIC VIEW')
    image('axon',1828,177,597,298.5)
    lines(1828,499,cap3,597)
    section(1828,552,'ELEVATION    /    '+n.upper()+' CLUSTER')
    text(2425,552,f"MAXIMUM HEIGHT   {src['heightFeet']:.2f} FT",13,pale,'B','right')
    image('front',1828,561,597,104.48)
    s.c.showPage();s.c.save()
    page=PdfReader(buffer).pages[0]
    title(page,name)
    writer=PdfWriter();writer.add_page(page)
    writer.add_metadata({'/Title':name+' - Miami Site Rule Set'})
    writer.write(str(out/(fname+'.pdf')))
    pack.add_page(page)
    print(fname,flush=True)
pack.write(str(out/'Miami Site - Seven Typologies.pdf'))
