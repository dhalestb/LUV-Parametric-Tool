from pathlib import Path
import json,math,os,zipfile,struct,hashlib,html
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as fonts
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit
from PIL import Image
D=Path(__file__).resolve().parents[2]/'public/architectural-articulation/production-3.1/v1'
os.chdir(D)
def read(f):return json.loads(Path(f+'.json').read_text(encoding='utf8'))
for n,k in [('A','arial'),('B','arialbd'),('I','ariali')]:fonts.registerFont(TTFont(n,'C:/Windows/Fonts/'+k+'.ttf'))
B=['Northern','Southern']
M=[read(n) for n in B];Q=[read(n+'-measure') for n in B];V=[read(n)['study'] for n in ['S015','N072','N008']]
site=read('Context');pr=read('Projection');R=read('Review')
pal=json.loads((Path(__file__).resolve().parent/'palette.json').read_text(encoding='utf-8-sig'))
W,L,ice,blue,te,cyan,ocean,line,ink,G=pal['colors'];K=pal['background'];rust=G;mint=blue;sectors=pal['sectors']
O={n:read(n+'-organization') for n in B}
import sys, court_geometry
from exchange import Drawings
court=Drawings(sys.modules[__name__])
proposals=court_geometry.proposals()
for n,m,q in zip(B,M,Q):
 O[n]['suspended']=[ring for r in m['regions'] if r.get('suspended') for ring in r['footprint']]
 for r in q['routes']['records']:
  r['publicProposal']=[r['outside']]+proposals.get(r['id'],[[1030,r['outside'][1]]])
def stats(a):
 hits=[s['options'][0]['travel'] for s in a['samples'] if s['options']]
 return f"{len(hits)} / {len(a['samples'])} bay samples reach a door. Longest first route {max(hits):.1f} ft. {sum(len(s['options'])>1 for s in a['samples'])} samples reach two doors."
def start(file,w=22,h=11):
 global C,H,A,num
 H=h*72;A=w*72;num=0
 C=canvas.Canvas(file+'.pdf',pagesize=(A,H),pageCompression=1)
 C.setTitle('The Interface    /    Miami Innovation Exchange    /    '+file)
def col(c):return HexColor(c)
def text(x,y,t,size=12,c=W,f='A',align=0):
 C.setFillColor(col(c));C.setFont(f,size)
 [C.drawString,C.drawCentredString,C.drawRightString][align](x,H-y,str(t))
def area(x,y,w,h,c):
 C.setFillColor(col(c));C.rect(x,H-y-h,w,h,stroke=0,fill=1)
def path(pts,c=W,l=.6,fill=None,dash=None,loop=False):
 if not pts:return
 z=C.beginPath()
 for i,(x,y) in enumerate(pts):(z.lineTo if i else z.moveTo)(x,H-y)
 if loop:z.close()
 C.setLineWidth(l);C.setStrokeColor(col(c));C.setDash(dash or [])
 if fill:C.setFillColor(col(fill))
 C.drawPath(z,stroke=int(l>0),fill=int(bool(fill)))
def bar(x,y,w,c=line):path([(x,y),(x+w,y)],c,.7)
def label(x,y,name,c=G,sz=10):
 w=fonts.stringWidth(name,'B',sz)+10;area(x-w/2,y-sz*.8,w,sz+6,K);text(x,y+sz*.42,name,sz,c,'B',1)
def paragraph(x,y,w,t,sz=13,c=L,lead=None):
 for s in simpleSplit(t,'A',sz,w):
  text(x,y,s,sz,c);y+=lead or sz*1.4
 return y
def head(title,side='SCHEMATIC DESIGN',sub=''):
 global num
 if num:C.showPage()
 num+=1;area(0,0,A,H,K)
 text(40,33,'THE  INTERFACE     /     MIAMI  INNOVATION  EXCHANGE      +      03.1',10,G,'B')
 text(A-40,33,side,11,L,'B',2);bar(40,45,A-80)
 text(40,87,title,32,W,'B')
 if sub:text(42,111,sub,12,L)
 bar(40,H-41,A-80)
 text(40,H-20,'ONE HERALD PLAZA     /     ARCHITECTURAL ARTICULATION      •      DESIGN REVIEW     /     DIMENSIONS IN FEET UNLESS NOTED',9,L,'B')
 text(A-40,H-19,'%02d'%num,13,G,'B',2)
def img(name,x,y,w,h):
 f=name+'.png'
 if not Path(f).exists():f=name+'-draft.png'
 a,b=Image.open(f).size;s=min(w/a,h/b);l=x+(w-a*s)/2;t=y+(h-b*s)/2
 C.drawImage(f,l,H-t-b*s,width=a*s,height=b*s);return l,t,s
def fit(rect,x,y,w,h,rot=False,scale=None):
 a,b,u,v=rect;s=scale or min(w/((v-b) if rot else (u-a)),h/((u-a) if rot else (v-b)))
 def F(pt):
  i,j=pt;dx=(i-(a+u)*.5)*s;dz=(j-(b+v)*.5)*s
  return (x+w/2+dz,y+h/2+dx) if rot else (x+w/2+dx,y+h/2-dz)
 F.s=s;F.rect=rect
 return F
def clip(x,y,w,h):
 C.saveState();q=C.beginPath();q.rect(x,H-y-h,w,h);C.clipPath(q,0,0)
def poly(F,rings,edge,l=.5,fill=None):
 if not rings:return
 q=C.beginPath()
 for r in rings:
  for j,v in enumerate(r):
   x,y=F(v);(q.lineTo if j else q.moveTo)(x,H-y)
  if len(r):q.close()
 C.setStrokeColor(col(edge));C.setDash([]);C.setLineWidth(l)
 if fill:C.setFillColor(col(fill))
 C.drawPath(q,stroke=int(l>0),fill=int(bool(fill)),fillMode=0)
def hatch(F,rings,c=blue,step=7,rev=False):
 if not rings:return
 C.saveState();q=C.beginPath();coords=[]
 for ring in rings:
  for j,v in enumerate(ring):
   x,y=F(v);coords.append((x,y));(q.moveTo if not j else q.lineTo)(x,H-y)
  q.close()
 C.clipPath(q,0,0,fillMode=0)
 xx,yy=zip(*coords);a=max(-3,min(xx));b=min(A+3,max(xx));u=max(-3,min(yy));v=min(H+3,max(yy))
 for t in range(int(a-(v-u)),int(b+1),step):
  path([(t,v if rev else u),(t+(v-u),u if rev else v)],c,.36)
 C.restoreState()
def cuts(F,groups,sty=1,section=False,projected=False,overview=False):
 # Join shared intersection endpoints before applying a cut fill. Ignore minute triangulation strokes.
 from collections import defaultdict
 for key,arr in groups.items():
  main=key in ('retained','wall','partition','roof','struct','terrazzo','floor','limestone')
  c=L if projected else ice if key=='glass' else G if key=='struct' else W if main else blue
  if overview and key=='retained':c=blue
  g=defaultdict(list)
  for i in range(0,len(arr),4):
   a=tuple(arr[i:i+2]);b=tuple(arr[i+2:i+4])
   if a==b:continue
   g[a].append(b);g[b].append(a)
  q=C.beginPath();openq=C.beginPath()
  for origin in tuple(g):
   while g[origin]:
    pt=origin;ring=[pt]
    while g[pt]:
     u=g[pt].pop();g[u].remove(pt);pt=u;ring.append(pt)
     if pt==origin:break
    if len(ring)<2:continue
    vs=[F(v) for v in ring]
    if max(abs(v[0]-vs[0][0])+abs(v[1]-vs[0][1]) for v in vs)<.36:continue
    closed=ring[0]==ring[-1];z=q if closed else openq
    for i,(x,y) in enumerate(vs):(z.lineTo if i else z.moveTo)(x,H-y)
    if closed:z.close()
  if overview and key=='glass':
   # Keep narrow pane cuts legible at the reduced site and ground scales.
   for width,color in [(3.2,ice),(1.15,ink)]:
    C.setLineWidth(width*max(1,sty));C.setStrokeColor(col(color));C.setDash([])
    for subpath in (q,openq):C.drawPath(subpath,stroke=1,fill=0)
   continue
  C.setLineWidth((.22 if projected else .69 if main else .35)*sty);C.setDash([])
  C.setStrokeColor(col(c));C.setFillColor(col(c if section or key=='glass' else line if overview and key=='retained' else L))
  C.drawPath(q,stroke=1,fill=int(not projected and (main or key=='glass')),fillMode=0)
  C.drawPath(openq,stroke=1,fill=0)
def program(F,m,level,opacity=.57):
 for r in m['regions']:
  if abs(level-r['level'])<.55:
   poly(F,r['footprint'],blue,.38,ink)
def core(F,m,level):
 for row in O[m['name']]['floors']:
  if abs(row['level']-level)>.55:continue
  poly(F,row['coreRings'],G,1.18);hatch(F,row['coreRings'],G,4)
  poly(F,row['serviceRings'],blue,.76);hatch(F,row['serviceRings'],ice,4,True)
  poly(F,row['reserveRings'],L,.71);hatch(F,row['reserveRings'],L,8)
 for r in m['support']['modules']:
  if abs(r['level']-level)>.55:continue
  x,z=r['door'];a=r['angle'];cs=math.cos(a);ss=math.sin(a)
  path([F((x-1.7*cs+3.4*math.cos(a+t*.157),z-1.7*ss+3.4*math.sin(a+t*.157))) for t in range(11)],ice,.55,None,[2,1])
  if F.s>3:label(*F(r['rings'][0][2]),'WC' if 'WC' in r['use'] else 'ME',ice,8)
def landscape(F,m):
 poly(F,m['deck'],blue,.55,ink)
 for t in m['landscape']['terraces']:
  poly(F,t['rings'],te,.58,ink)
  hatch(F,t['rings'],line,10)
  path([F(v) for v in t['walk']],G,1.65)
 for t in m['landscape']['beds']:
  poly(F,t['rings'],ice,.45,line);hatch(F,t['rings'],blue,4,True)
def base(F,m):poly(F,[m['polygon']],L,.8,K)
def ground_cut(F,m,overview=False,glass_only=False):
 n=m['name']
 if not glass_only:cuts(F,read(n+'-lower'),.50 if overview else .73,projected=True,overview=overview)
 # Main cut plus the gallery at its own lower datum. Mask the overlap through the floor boundary.
 gallery=O[n]['floors'][0]['rings']
 for inside,suffix in [(False,'-5.45'),(True,'-gallery')]:
  C.saveState();g=C.beginPath()
  if not inside:g.rect(0,0,A,H)
  for ring in gallery:
   for i,pt in enumerate(ring):
    a,b=F(pt);(g.moveTo if i==0 else g.lineTo)(a,H-b)
   g.close()
  C.clipPath(g,0,0,fillMode=0)
  groups=read(n+suffix)
  if glass_only:groups={'glass':groups.get('glass',[])}
  cuts(F,groups,max(.48,F.s/5.8) if overview else max(.72,F.s/3.8),overview=overview);C.restoreState()
def plan(F,m,y):
 n=m['name'];base(F,m)
 if y<3:
  for t in O[n]['features']:
   if t['id']=='vertical-walls':poly(F,t['rings'],te,.55,ink);hatch(F,t['rings'],blue,8)
   if t['id']=='room-within-volume':hatch(F,t['rings'],line,12,True)
  for t in m['landscape']['beds']:poly(F,t['rings'],ice,.42,te)
  if m.get('arrival'):poly(F,m['arrival']['rings'],G,.88,ink)
 if y>26:landscape(F,m)
 program(F,m,y)
 if y<3:
  ground_cut(F,m)
  for ring in O[n]['suspended']:path([F(pt) for pt in ring],ice,1.05,None,[4,2],True)
  for t in m['landscape']['terraces']:path([F(v) for v in t['walk']],G,1.13)
 else:cuts(F,read(n+('-14.75' if y<12 else '-20.23' if y<26 else '-34.75')),.94)
 core(F,m,y)
def stairs(F,m):
 for s in m['paths']:
  if s.get('kind')=='stair':
   pts=[F((x,z)) for x,y,z in s['points']]
   path(pts,G,1.55);label(*pts[0],'UP',G,8)
def exits(F,q,draw=True):
 for r in q['routes']['records']:
  if draw:
   if r.get('alternate'):path([F(v) for v in r['alternate']['path']],ice,1.1,None,[5,2])
   if r.get('path'):
    path([F(v) for v in r['path']],K,3.6)
    path([F(v) for v in r['path']],G,1.88,None,None if r['primary'] else [4,3])
   path([F(r['target']),F(r['outside'])],ice,1.6,None,[4,2])
   path([F(v) for v in r['publicProposal']],blue,1.1,None,[1,3])
   x,z=r['target'];a=r['rad']
   if r['type'] in ('infill','lobby'):
    path([F([x+2*math.sin(a)+4*math.cos(a+math.pi/2+j*math.pi/20),z-2*math.cos(a)+4*math.sin(a+math.pi/2+j*math.pi/20)]) for j in range(11)],W,.8,None,[2,2])
  label(*F(r['target']),r['id'] if r.get('primary') else r['id']+' ?',G,10)
def gold(F):
 for v in V:
  poly(F,[v['outline']],G,2)
  label(*F(v['outline'][3]),v['id'],G,11)
def axo(file,x,y,w,h,mode='locator'):
 l,t,s=img(file,x,y,w,h)
 def F3(q):
  a=[v-u for v,u in zip(q,pr['at'])]
  return l+s*(pr['W']/2+pr['scale']*(sum(i*j for i,j in zip(a,pr['right']))-pr['cx'])),t+s*(pr['H']/2+pr['scale']*(-sum(i*j for i,j in zip(a,pr['up']))-pr['cy']))
 if mode=='locator':
  for v in V:
   pts=[F3([a,1,b]) for a,b in v['outline']]
   path(pts,K,4,loop=True);path(pts,G,2.5,loop=True);label(*pts[2],v['id'],G)
 elif mode=='movement':
  for r in R['series']+R['landscapeRoutes']:
   if r['kind']=='cinematic':continue
   pts=[F3([i,j-4.9,k]) for i,j,k in r['points']]
   path(pts,K,4);path(pts,rust if r['kind']=='stair' else te,2.5)
def note(x,y,w,title,body):
 text(x,y,title,14,G,'B');return paragraph(x,y+22,w,body,12)
concept="""The Interface turns the distance between two existing Miami buildings into a workplace shared by five industries. At One Herald Plaza, the city arrives from the street while the bay draws people along the opposite edge. The exchange court gives these two movements a common address. A daytime appointment can begin here without bringing a visitor through a secure studio. In the evening, the same court can lead to a critique, a demonstration or a garden walk.

The project keeps the inherited L, U and V assemblies legible. Short returns bound a pane. A flat L and an upright U make a gallery bay. Fanning those bays across the tapered edge varies the daylight slots. The long gallery gathers work behind the depth of the letter returns. Glass occupies short, bounded gaps between them. The upper walk stays outside. In the stepped fields, the highest continuous bank carries pedestrians past planted pockets while the lower terraces offer places to stop. In the south, the tall lobby remains an orientation space. In the north, rooms held above the floor keep their existing boundaries.

Three cuts test the limits of this approach. At the southern corner, the garden meets a clinical design bench where visitors can see a demonstration through a screen. On the northern edge, an open critique table and a quieter consultation room share the same low roof. Inside the northern plate, a stair beside the gathering space joins software teams on two levels without consuming the entire opening.

A larger view is useful only when the work allows it. The proposal keeps sensitive discussions behind an acoustic return and uses the open floor for exchange. Each study therefore pairs its drawings with measurements of clear space, movement and sight. Those comparisons make the cost of a screen, a stair or a desk visible before the next design decision."""
def overview():
 head('The Interface','01     /     CONCEPT + PROCESS','A civic exchange between the street and Biscayne Bay')
 axo('Exchange',40,133,953,573,'mass')
 for i,line1 in enumerate(['01   Recover the two saved forms','02   Trace roof, return and terrace geometry','03   Test three occupied sections','04   Compare clear and furnished floors']):
  text(43+(i%2)*460,713+18*(i//2),line1,11,te,'B')
 y=144
 for par in concept.split('\n\n'):y=paragraph(1028,y,501,par,12.35,W,16.7)+15
 head('Workday and evening occupation','02     /     CLIENT','Assignment 3   /   Client C, Waterfront Work-Leisure Workplace     •     These attendance figures describe the project as a whole.')
 for i,(a,b,d) in enumerate([('Workday','400–500','Controlled benches, production and studios'),('Evening edge','~800','Court, gallery and public demonstration'),('Badge holders + visitors','~1,500','Access population across time')]):
  x=45+i*504;text(x,170,a,16,L);text(x,226,b,40,G,'B');area(x,250,[150,240,450][i],6,te);text(x,284,d,13,W)
 bar(42,319,1495);text(42,357,'Program priorities',21,W,'B')
 for i,s in enumerate(['OV','VC','CA','VI','CE']):text(308+i*75,398,s,13,L,'B',1)
 for j,(s,v) in enumerate(zip(sectors,['bio','finance','tech','shop','design','shared'])):
  y=441+j*45;text(43,y,('Overall client' if s=='shared' else s.title()),16,W,'B')
  for i,h in enumerate(Q[0]['profile'][v]):
   area(281+i*75,y-17,54,21,ink);area(281+i*75,y+4,54*h/5,2,sectors[s]);text(308+i*75,y,h,13,W,'B',1)
 text(45,714,'Priority from 1 to 5   /   Client preferences, separate from performance grades.',11,L)
 for j,(s,t) in enumerate([('Biotechnology and healthcare','Controlled bench work in N-01 and S-03. The S015 satellite supports dry review.'),('Finance','Confidential discussions stay off the public route. N-12 uses the suspended room only.'),('Technology','The N008 commons gives paired teams a shared table and a covered overlook.'),('Manufacturing','Keep prototype movements on the south gallery service side, clear of visitor queues.'),('Design','Critiques face the edge. The materials table and private consultation bay sit apart.'),('Shared infrastructure','N-07 reception, shared meeting tables, the Southern void lobby and the exchange court.')]):
  x=730;y=367+j*58;text(x,y,s,13,ice,'B');paragraph(x,y+18,790,t,12,W)
 court.overall('site')
 head('Three cuts through the waterfront','04     /     GOLD LOCATORS','The boxes define the full-height model extents. The small source fields and saved study contours remain inside the working drawings.')
 axo('Exchange',38,122,991,609)
 for i,v in enumerate(V):
  a,b,u,w=v['rect'];x=1070;y=173+177*i;text(x,y,v['id']+'    /    '+v['type'],19,G,'B')
  text(x,y+28,v['name'],16,W);text(x,y+57,f'X   {a} to {u}       Z   {b} to {w}       /       {u-a} × {w-b} ft',13,L)
  text(x,y+83,'Survey cut   '+str(v['angle'])+'°     /     '+['Stepped Amphitheater','Flat-Deep Plate','Flat-Deep Plate'][i],12,te)
  bar(x,y+111,450)
 text(1070,708,'Y is vertical. Model cuts retain world coordinates.',12,L)
 court.overall('ground')
 for m,q in zip(M,Q):
  n=m['name'];head(n+'    /    Upper occupation','06–07     /     LEVELS','The exterior promenade follows the upper gallery at +30.65 ft. Gold marks vertical access. North points up.')
  z=-1920 if n=='Northern' else -2345
  for j,h in enumerate([10.65 if n=='Northern' else 1.4,30.65,16.65 if n=='Northern' else 20]):
   x=40+503*j;F=fit([1055,z-181,1348,z+181],x,142,478,483)
   if j==2 and n=='Southern':
    base(F,m);cuts(F,read(n+'-20.23'))
   else:plan(F,m,h);stairs(F,m)
   if h!=20:
    for zone in m['regions']:
     if abs(zone['level']-h)<.5:
      a,_,b=zone['camera']['eye'];label(*F([a,b]),zone['id'],W,9)
   text(x,654,['Mezzanine    +10.65' if n=='Northern' else 'Lobby threshold    +1.40','Gallery    +30.65','Suspended room    +16.65' if n=='Northern' else 'Void lobby    cut at +20.23'][j],16,G,'B')
   paragraph(x,680,470,['Two stairs enter the existing overhead openings.' if n=='Northern' else 'Preserve the high lobby beside the controlled court entry.','The enclosed room stops short of the planted deck.','A compact private room occupies its inherited shell.' if n=='Northern' else 'This is a section through the tall space, without a new floor.'][j],11.5)
 for x,c,name in [(42,W,'Section cut'),(280,L,'Projection'),(530,ice,'Glazing'),(758,G,'Vertical circulation')]:
  path([(x,720),(x+38,720)],c,2.5);text(x+52,724,name,12,L)
 text(1538,724,'N   ↑',13,G,'B',2)
 head('Massing and activity','08     /     AXONOMETRICS','Left    /    Occupied fit-out by sector with the main shell lifted away for visibility.     Right    /    Routes on the retained shell.')
 axo('Systems',37,129,746,457,'program');axo('Exchange',797,129,746,457,'movement')
 note(43,620,684,'Long rooms behind a broken edge','The long Northern plate supports paired work floors. The deeper Southern galleries hold fabrication behind the public arrival. Shell removal is a drawing convention.')
 note(805,620,709,'Paths and vertical connections','Blue traces walking routes. Gold marks stairs. Separate paths need a verified connection before they can serve as one accessible route.')
 for j,(tag,c) in enumerate(sectors.items()):
  x=45+j*124;area(x,706,17,15,c);text(x+21,719,tag.title(),11,W)
 court.landscape_sheet()

def safety():
 for i,(n,m,q) in enumerate(zip(B,M,Q)):
  a=q['routes'];head(n+'    /    Ground-floor exit access',str(i+10)+'     /     EGRESS STUDY','Sprinklered studio assumption     /     300 ft maximum travel     /     149 ft remote separation     /     seek a choice within 100 ft     /     north up')
  F=fit([1020,-2110,1360,-1725] if not i else [1020,-2540,1360,-2115],41,125,565,576)
  plan(F,m,1.35);stairs(F,m)
  for r in a['samples']:
   if r['options']:path([F(p) for p in r['options'][0]['path']],te,.47)
   else:label(*F(r['bay']),'×',W,11)
  exits(F,q)
  for r in a['records']:label(*F(r['origin']),r['zone'],ice,9)
  x=655
  for j,t in enumerate(['Door','Origin','Old gap','To door','Landing','Second door','Intervention']):
   text(x+[0,60,142,224,307,390,525][j],166,t,12,blue,'B')
  for j,r in enumerate(a['records']):
   alt=r.get('alternate');d='Slide entire short return' if r['type'].startswith('side-') else 'Set back reception threshold' if r['type']=='lobby' else 'Convert infill to doorway'
   for k,t in enumerate([r['id'],r['zone'],round(r['original']['gap'],1),round(r['distance'],1),r['discharge'],(alt['to']+'  /  '+str(round(alt['distance'],1))+' ft') if alt and alt['checked'] else 'Unproved',d]):
    text(x+[0,60,142,224,307,390,525][k],199+j*30,t,12,G if k==0 else W)
  bar(x,303,845)
  note(x,333,842,'01    /    Doors and landings',stats(a)+' Gold traces four selected origins to proposed openings. Aqua dashes continue to supported exterior landings. Dots indicate unverified public-way links. Crosses mark missed bays. Fine blue lines show sampled approaches.')
  note(x,425,842,'02    /    Remoteness and common path',f"The widest pair is {a['pairs'][0]['pair']} at {a['pairs'][0]['d']:.1f} ft. "+('No pair of exits was reached from the same sampled bay. Interior stairs from the plate reach N3 at their feet. Both gallery stair ties need work.' if not i else 'S1 and S2 diverge early from the two checked origins but are only %.1f ft apart. Neither the lobby nor the finance approach proves a remote alternative. Connect the gallery stair feet.'%a['pairs'][-1]['d']))
  note(x,521,840,'03    /    Proposed opening review',('N1 and N2 move individual panels beside reception and finance. N3 turns past the technology fit-out to the recessed edge. N4 serves the court.' if not i else 'Move S2 to the fabrication gallery beside the stair. Move S3 out of the solid sequence into the tall reception volume. S4 now serves the finance edge.')+' Approve new jambs, bearings and door hardware before construction.')
  note(x,618,844,'04    /    Checks still needed','A 3 ft wide, 7 ft tall test sampled bearing and obstruction to the landing. Check door swings, clear opening, turning, fire protection, slope and street continuity. Keep service traffic clear of visitors. Occupant loads and accessible escape remain open.')
  text(43,727,'Studio review    /    Paths show geometric tests. The dotted extensions have no verified pavement, grade or right of passage.',11,L)
 head('Cores and structural continuity','12     /     STRUCTURE','Projected floor envelopes in ft²    /    actual vertical circulation shown separately from support uses and possible conversions')
 axo('Structure',40,120,690,375,'structure')
 for i,(n,m) in enumerate(zip(B,M)):
  x=44+i*340;z=-1920 if not i else -2345;F=fit([1040,z-187,1350,z+187],x,455,260,210);base(F,m);core(F,m,1.32);stairs(F,m)
  text(x+45,691,n+'   /   ground',11,W,'B')
 x=744
 for j,t in enumerate(['Floor','Y','Gross','Net','Core','%','Svc','Held','Gap']):
  text(x+[0,150,213,300,378,454,524,596,674][j],164,t,11,blue,'B')
 for i,(n,q) in enumerate(zip(B,Q)):
  for j,r in enumerate(q['areas']):
   y=195+(j+i*4)*29
   for c,t in enumerate([n[0]+'   '+r['use'],f"{r['level']:.2f}"]+[f"{r[k]:,.2f}" if k=='pct' else f"{r[k]:,.0f}" for k in ['gross','net','core','pct','service','reserve','shortfall']]):
    text(x+[0,150,213,300,378,454,524,596,674][c],y,t,11.6,G if c in [4,5] else W)
  bar(x,y+10,757)
 note(x,388,750,'Actual versus proposed','Gold hatching marks lifts, stair flights and landings within measured envelopes. Reverse blue marks service rooms. Gray marks a possible conversion. Gap measures the additional area to 20%. Every measured floor falls short of the 20–30% studio range.')
 note(x,491,750,'Floor boundaries','Measure the ground gallery, plate and mezzanine separately at their own levels. Clip the upper gallery to the covered interior. Net tracks scheduled uses after service and core deductions. The irregular lobby, open gardens and suspended pod have no reliable independent gross takeoff.')
 note(x,604,744,'Structural review','Retain both letter bearings to the suspended room. Check the plate piers, trimmed edges, sliding returns, stringers, lobby transfers and planter loads. Reserve rated shafts and protected stairs before fixing tenant areas. Neither riser capacity nor lateral stability is confirmed.')
 head('Original roof, occupied edge','13     /     ENVELOPE REVIEW','Read the opening from the source return. Retain the highest garden terrace as the walkway.')
 for i,n in enumerate(B):
  r=read(n+'-audit');x=40+i*758;img(n+'-overall',x,125,730,342);text(x,482,n,15,W,'B')
  for j,s in enumerate(r['summary']):
   text(x,507+j*21,f"{s['level'].title()}     {s['webs']} returns     /     {s['retained']} panes kept     /     {s['new']} new     /     {s['noPair']} unpaired     /     {s['blocked']} obstructed or too small",11.4,te)
  note(x,566,704,'Restoring the Flat-Deep roof' if not i else 'Keeping the void lobby open',('The reconstruction ceiling followed 15.25 and 11.25 ft fit-out heights on the mezzanine. Both 2B.2 and 2B.3 carried those exposed lids. The original roof now closes the missing portions at +20.603 ft (19.95 ft above the site datum). Its soffit leaves roughly 9.2 ft above the upper finish. Glazing and fixtures stop below it.' if not i else 'The gallery and lobby keep their inherited roof profiles. A partial return receives a recessed pane only between known bearings and clear of solid geometry. No cuts were made for glazing. Open deck edges are exterior. No evidence supports a new roof over the Vertical Void Lobby.'))
 text(42,713,'Verify unpaired returns, remaining roof seams and all proposed doors in the opening register. Unpaired edges do not receive generic glass.',12,rust)
def detailplan(v,i,x,y,w,h):
 a,b,u,r=v['rect'];s=max(i for i in [1,1.5,2.25,3,4.5,6.75,9,13.5,18] if i<=min((w-16)/(u-a),(h-42)/(r-b)));F=fit(v['rect'],x+8,y+16,w-16,h-38,scale=s)
 s=read(v['id']+'-cuts');xx,yy=F([a,r]);clip(xx,yy,(u-a)*F.s,(r-b)*F.s)
 m=M[B.index(v['n'])];base(F,m);program(F,m,v['levels'][i],.38)
 cuts(F,s['low'][i],.64,projected=True);cuts(F,s['plan'][i],1.32);core(F,m,v['levels'][i])
 poly(F,v['original'],G,.95);poly(F,v['field'],te,.52)
 for j,q in enumerate(s['lines']):
  cx,_,cz=q['origin'];d=q['rad'];path([F([cx+math.cos(d)*t,cz+math.sin(d)*t]) for t in (-200,200)],G if j else te,.9,None,[7,4])
 for route in R['series']:
  if not(route['name'].startswith(v['id']) and ('upper approach' if i else 'lower approach') in route['name']):continue
  pts=[F([xx,zz]) for xx,yy,zz in route['points']]
  path(pts,K,2.7);path(pts,te,1.2)
 path([F([xx,zz]) for xx,yy,zz in v['stair']['points']],rust,2.5)
 sx,_,sz=v['stair']['points'][-1 if i else 0];label(*F([sx,sz]),'DN' if i else 'UP',G,8)
 for j,t in enumerate(v['fittings']):
  if t['level']==v['levels'][i]:label(*F(t['bay']['point']),str(j+1),G,10)
 C.restoreState()
 text(x+9,y+14,f"Y   +{v['levels'][i]:.2f} ft    /    1:{864/F.s:.0f}",11,W,'B')
 length=20*F.s;path([(x+12,y+h-12),(x+12+length,y+h-12)],W,2);text(x+length+17,y+h-8,'20 ft',9,W)
def sect(v,i,x,y,w,h,prior=False):
 a,b,u,z=v['rect'];q=read(v['id']+'-cuts');g=q['lines'][i];cx,_,cz=g['origin'];d=g['rad'];ss=[]
 for t,l,r in [(math.cos(d),a-cx,u-cx),(math.sin(d),b-cz,z-cz)]:
  if abs(t)>.00001:ss.append(sorted([l/t,r/t]))
 lo=max(t[0] for t in ss);hi=min(t[1] for t in ss);cap=54 if v['id']=='S015' else 38
 F=fit([lo,-2,hi,cap],x,y,w,h)
 x1=F([lo,0])[0];x2=F([hi,0])[0];clip(x1,y,x2-x1,h)
 for k in v['levels']+[20.653]:
  path([F([lo,k]),F([hi,k])],line,.55,None,[3,3])
 if not prior:cuts(F,q['background'][i],.82,projected=True)
 cuts(F,(read(v['id']+'-parentCuts') if prior else q)['sections'][i],1.24,True)
 C.restoreState()
 path([(x+5,y+h-7),(x+5+F.s*20,y+h-7)],W,1.8);text(x+11+F.s*20,y+h-3,'20 ft',9)
def grades(v,x,y,w):
 id=v['id'];rows=['saved','prior','developed','furnished']
 text(x,y,'Published   /   refined    •    scores out of 100',15,G,'B')
 for j,c in enumerate(['Model','OV','VC','CA','VI']):text(x+j*w/5,y+31,c,11,te,'B')
 for i,r in enumerate(rows):
  f=id+'-'+r+'-evaluation';q=read(f) if Path(f+'.json').exists() else None
  yr=y+59+26*i;text(x,yr,r.capitalize(),11,W)
  if not q:continue
  for j,k in enumerate(['openVolume','visuallyConnected','circulationActivated','verticallyIntegrated']):
   def g(a):return '—' if q[a].get(k)==None else f"{q[a][k]:.1f}"
   text(x+(j+1)*w/5,yr,g('published')+' / '+g('refined'),11,W)
 text(x,y+163,'Centralized    /    pending confirmation for each floor',11,rust,'B')
titles=[
 ('From seating to clinical review','S015 begins outside. The gold saved study meets the stepped field and the Vertical Void Lobby. The extended cut reaches S-05 and its interior stair. The original S-03 controlled research suite remains further west. This satellite supports health-device consultation and dry testing only.','Visitors stop at the glazed bench. Staff enter the pocket return behind the screen. The upper prototype bench belongs to manufacturing. There is no new lab above the garden.','Preserve the tall letter faces and the long view across the planted field. Coordinate access control, clean finishes, extraction, hand washing and secure storage before any laboratory use.'),
 ('Critique at the water edge','The N072 study occupies the Flat-Deep Plate, about 103 ft from water in the survey. A low consultation room contains confidential reviews while the table faces the longer studio. An interior stair takes one side of the existing overhead opening.','The critique table sits behind a protected return. A pin-up rail and material library face the upper landing. The plate perimeter retains its own glazing. Linear Edge returns belong to the separate street gallery.','The smaller table restores the open field. The 176 ft² of covered tall space remains well below the original 1,532 ft². Keep the roof and mezzanine intact. Review the upper room sightlines.'),
 ('A commons within the plate','N008 links the software mezzanine to the lower research and technology interface. A stair takes the side of the existing opening and leaves a covered double-height slot. Keep the shared huddle accessible without taking visitors through private benches.','The lower table and upper forum are separate gathering candidates. N001 is the reception forum about 101 ft along the checked interior route. The two spaces are connected by a route and do not share one atrium.','A low writable rail replaces the screen beside the stair. The unoccupied side of the opening contributes vertical air. The stair itself is excluded as proof of vertical integration.')]
def descriptors(v):
 d=read(v['id']+'-furnished-evaluation')['drawings']
 for j,key1 in enumerate(['openVolume','visuallyConnected','circulationActivated','verticallyIntegrated','centralized']):
  x=46+293*j;F=fit(v['rect'],x,532,244,144)
  def project(p):return F([p[0],-p[1]])
  poly(F,[v['outline']],L,.48,ink)
  for layer in d[key1]:
   c=layer['color'];assert c in pal['colors']
   ts=layer['triangles']
   for t in range(0,len(ts),9):
    path([project(ts[t+i:t+i+3]) for i in [0,3,6]],c,.18,c,loop=True)
   for points in layer['lines']:path([project(z) for z in points],c if j==3 else G,.6 if j==3 else 1.22)
   for point in layer['points']:label(*project(point),'+',G,9)
  text(x+122,698,['OV    Continuous fields','VC    Views and eye rays','CA    Local networks','VI    Covered tall space','CE    Proposed foci'][j],11,W,'B',1)
 text(44,732,'Refined evaluator    /    All levels projected in plan. Gold marks secondary OV fields, sightlines and approaches. CE remains unscored. Full floor records accompany the model.',11,L)
def detail(v,j):
 id=v['id'];title,brief,route,end=titles[j];section=id+'    /    '+v['type'].upper()
 head(title,section+'     /     PLANS','Gold    study and stair     /     blue    source field and section A     /     dashed gold    section B     /     north up')
 for i in [0,1]:detailplan(v,i,42+i*558,137,537,545)
 x=1184;yy=note(x,160,344,'01     /     Inheritance',brief)
 yy=note(x,yy+25,344,'02     /     Threshold',route)
 for i,t in enumerate(v['fittings']):text(x,yy+28+i*26,str(i+1)+'     '+t['title']+'    /    '+t['space'],12,W)
 text(45,721,'Cut heights   +3.83 ft above each floor with low fittings superimposed. Blue paths show checked approaches to the interior stair.',11,L)
 head(id+'    /    Section and enclosure',section+'     /     TECTONICS','A    Survey plane at '+str(v['angle'])+'°     /     B    Occupied cross section     /     Dashed datums    /    Gray background cut at 5.5 ft depth')
 for i,name in enumerate(['A    /    Inherited survey cut','B    /    Through the detailed bay']):
  x=43+i*499;text(x,152,name,14,te,'B')
  sect(v,i,x,167,473,190,True);text(x,370,'SAVED  /  '+M[B.index(v['n'])]['parent'][:8],10,L,'B')
  sect(v,i,x,380,473,197);text(x,597,'DEVELOPED  /  '+id,10,G,'B')
 img(id+'-front',1056,141,477,240);img(id+'-axon',1056,394,477,263)
 text(1060,390,'East elevation    /    cut model',10,L)
 note(43,633,912,'Reading the section',end)
 text(1057,686,'Section model   1:'+str(v['scale'])+'    /    full-height crop',12,G,'B')
 head(id+'    /    Light and occupation',section+'     /     PERSPECTIVES','Review views from the modeled rooms and their approach. Lighting and material responses are preliminary.')
 for i,t in enumerate(['interior','exterior']):img(id+'-'+t,38+i*759,139,749,455)
 note(42,625,685,'01     /     Inside',route)
 note(803,625,697,'02     /     Outside',end)
 head(id+'    /    Spatial performance',section+'     /     EVIDENCE','Each stage uses the same world-space crop. The published and refined evaluators remain separate. Physical floor readings below are supplemental.')
 grades(v,45,172,650)
 m=Q[B.index(v['n'])]['comparisons'][id]
 x=766;text(x,172,'Level-by-level measurements',15,G,'B')
 for i,t in enumerate(['Stage','Y','Field','Air ft³','Sight','Links','Tall','Reach']):text(x+96*i,204,t,11,te,'B')
 for i,(k,rs) in enumerate(m.items()):
  for r in rs:
   y=228+i*56+rs.index(r)*21
   for a,b in enumerate([k.title(),round(r['level'],2),r['continuous'],f"{r['volume']:,}",str(round(r['sightPct'],1))+'%',r['links'],r['double'],r['reachable']]):text(x+a*96,y,b,11.5,W)
  bar(x,y+12,750)
 note(43,366,657,'Reading the scores','OV   Open Volume      /      VC   Visually Connected      /      CA   Circulation Activated      /      VI   Vertically Integrated. Saved is the original crop. Prior is Production 3. Developed retains fixed work. Furnished adds equipment.')
 paired=read('Paired-sightlines')[id]
 note(43,454,671,'Physical checks','Field and air measure the largest connected floor and its volume. Sight tests eye rays. Links count clear neighbours. Tall requires cover and ≥16 ft height. Reach measures the connected field at a proposed focus.')
 note(766,454,745,'Visibility from the same points','Separate check using identical positions in the two furnished models. The upper table uses new samples at each stage.   '+'     /     '.join(f"Y +{t['level']:.2f}    {t['priorPct']:.1f}% to {t['currentPct']:.1f}%   ({t['tests']:,} rays)" for t in paired))
 descriptors(v)

def closing():
 head('Review and handoff','26     /     COMPLETION REGISTER','Study models use the same Y-up world coordinates as the saved architecture. Rhino uses feet with Z up. GLB uses a metre conversion at the root.')
 for i,(k,r) in enumerate([
 ('Context   /   sheets 01–05','Concept, attendance, client priorities, gold locator plan, combined axonometric and ground plan. Use the separate four print tiles for measured work.'),
 ('Organization   /   sheets 06–09','Upper floors, use and circulation projections, stepped banks, exterior deck, rain gardens and the two court approaches.'),
 ('Engineering   /   sheets 10–13','Exit access, lifts, core reserves, roof and glazing comparisons. Public-way ties remain open. No code or capacity approval.'),
 ('Detail   /   sheets 14–25','S015, N072 and N008. Two levels, two cuts with saved comparisons, east elevation, model view, perspectives and descriptor readings per study.'),
 ('Models   /   three sets','Open the independent Rhino, OBJ and GLB files. At 1:144 or 1:96, import all three STL components together in mm. Check minimum webs and supports, cut-plane edges and part unions before printing.'),
 ('Presentation   /   review only','Three 18-inch posters, camera sequences, site GLB and measured comparisons. Validate walk transitions, door locations and Centralized on each floor before final imagery or video.')]):
  x=43+(i%2)*755;y=171+(i//2)*141;note(x,y,695,k,r)
 bar(44,557,1490)
 note(43,589,707,'Source material','Assignment 3, Client C. Assignment 4, sections 2.2–2.4. The Interface architectural concept and the inherited sector priorities. Saved Northern 5012c4a1 and Southern 9071c4ff. Existing polygons and 60 / 40 / 20 ft bands retained. The model surface is the drawing reference.')
 note(797,589,715,'Outstanding decisions','Confirm the primary gathering area on every level, occupied room capacities, accessible routes, fire separation and public discharge. Coordinate enclosure joints, daylight, wind, moisture, services, suspended-room bearings and planting loads. N008 is an internal field adjacent to the earlier N018 opening.')
 C.save()
def evidence(v,level,x,y,w,h):
 m=Q[B.index(v['n'])]['comparisons'][v['id']]['furnished'][level];e=m['evidence']
 F=fit(v['rect'],x,y,w,h);clip(x,y,w,h)
 poly(F,[v['outline']],L,.58,ink)
 for field,c in [('clear',cyan),('covered',ice)]:
  for p in e[field]:
   a,b=F(p);area(a-F.s,b-F.s,1.9*F.s,1.9*F.s,c)
 if e.get('focus'):label(*F(e['focus']),'+',G,10)
 C.restoreState()
def posters():
 start('Posters',18,18)
 for j,v in enumerate(V):
  id=v['id'];t,brief,route,end=titles[j]
  head(id+'     /     '+t,v['type'].upper()+'     /     '+str(j+1).zfill(2),'One Herald Plaza   •   '+v['n']+' cluster    /    '+v['name']+'     /     '+['Stepped Amphitheater','Flat-Deep Plate','Flat-Deep Plate'][j])
  for i in range(2):
   x=40+i*397;detailplan(v,i,x,137,372,330)
   text(x+7,490,('01    LOWER' if not i else '02    UPPER')+'    /    NORTH UP',11,G,'B')
  img(id+'-interior',835,130,420,246);paragraph(835,393,406,route,12,W,16)
  bar(42,509,1212)
  text(43,539,'03    OCCUPIED SECTION    /    B',12,G,'B')
  sect(v,1,44,552,721,327)
  img(id+'-axon',790,523,456,288);paragraph(793,826,452,end,12,L,16)
  bar(42,923,1212)
  grades(v,44,961,578)
  text(46,1166,'OV   open volume        VC   visual connection',11,L)
  text(46,1188,'CA   circulation activity        VI   vertical integration',11,L)
  text(46,1211,'Saved form   /   Production 3   /   fixed work   /   furnished',11,blue)
  m=Q[B.index(v['n'])]['comparisons'][id]['furnished']
  for i,d in enumerate(m):
   x=645+308*i;evidence(v,i,x,953,276,164)
   text(x,1144,f"Y +{d['level']:.2f}    /    {d['continuous']:,} ft² connected",12,W,'B')
   text(x,1165,f"{d['volume']:,} ft³ air    /    {d['double']} ft² tall",12,L)
  text(645,1200,'Cyan    connected floor      /      aqua    covered height ≥ 16 ft within it',11,blue)
  text(645,1220,'+    review focus      /      tall totals include separate floor components',10,L)
 C.save()
def tile():
 F=court.master()
 x=2540;y=1310
 for i in range(5):area(x+i*72,y,72,11,W if i%2==0 else G)
 for i in range(6):text(x+i*72,y+34,str(20*i),14,W,'B',1)
 text(x,y-18,'100 ft   /   5 inches',15,G,'B')
 for x,y in [(1584,37),(1584,1540),(30,792),(3138,792),(1584,792)]:
  for a,b in [(-14,0),(0,-14)]:
   path([(x+a,y+b),(x-a,y-b)],K,3.8);path([(x+a,y+b),(x-a,y-b)],W,1.15)
 for j,(x,y) in enumerate([(52,33),(3118,33),(52,1562),(3118,1562)]):text(x,y,'REGISTER    '+['A1','A2','B1','B2'][j],11,G,'B',2 if j%2 else 0)
 assert abs(F([1100,-1900])[1]-F([1000,-1900])[1]-360)<1e-6
 C.save()
 from pypdf import PdfReader,PdfWriter,Transformation,PageObject
 source=PdfReader('Ground.pdf');out=PdfWriter()
 for i in [1,0]:
  for j in [0,1]:
   page=PageObject.create_blank_page(width=1584,height=792)
   page.merge_transformed_page(source.pages[0],Transformation().translate(-1584*j,-792*i))
   out.add_page(page)
 out.write('Ground-tiles.pdf')
if __name__=='__main__':
 start('Interface');overview();safety()
 for j,v in enumerate(V):detail(v,j)
 closing()
 if '--drawings-only' not in sys.argv:posters()
 court.study();tile()
 print('Complete',len(concept.split()))
