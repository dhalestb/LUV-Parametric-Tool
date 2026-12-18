from pathlib import Path
import json,math,os,zipfile,struct,hashlib,html
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as fonts
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit
from PIL import Image
D=Path(__file__).resolve().parents[2]/'public/architectural-articulation/production-3/v1'
os.chdir(D)
def read(f):return json.loads(Path(f+'.json').read_text(encoding='utf8'))
for n,k in [('A','arial'),('B','arialbd'),('I','ariali')]:fonts.registerFont(TTFont(n,'C:/Windows/Fonts/'+k+'.ttf'))
B=['Northern','Southern']
M=[read(n) for n in B];Q=[read(n+'-measure') for n in B];V=[read(n)['study'] for n in ['S015','N072','N008']]
site=read('Context');pr=read('Projection');R=read('Review')
G='#EFBB58';W='#F6F4EB';L='#B4C4C4';K='#000000';te='#67CFBD';blue='#6CB6DB';rust='#F69065';mint='#9DC787';ink='#172327';line='#425153'
sectors=dict(zip(['biotech','finance','technology','manufacturing','design','shared'],['#64C2A9','#AB99D5','#74C2EE','#F1A76D','#E19CBF','#E6CC84']))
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
 text(40,33,'THE  INTERFACE     /     MIAMI  INNOVATION  EXCHANGE      +      03',10,G,'B')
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
def cuts(F,groups,sty=1):
 C.setDash([])
 for key,arr in groups.items():
  c={'struct':G,'glass':blue,'steel':'#B1CACD','ash':'#DCAB78','retained':'#C0CFCD','leaf':mint,'frond':mint,'walk':'#AD9C81','groundcover':mint}.get(key,W)
  C.setStrokeColor(col(c));C.setLineWidth((.73 if key in ['struct','glass'] else .43)*sty)
  q=C.beginPath()
  for i in range(0,len(arr),4):
   x,y=F(arr[i:i+2]);u,v=F(arr[i+2:i+4])
   if abs(x-u)+abs(y-v)<.04:continue
   q.moveTo(x,H-y);q.lineTo(u,H-v)
  C.drawPath(q)
def program(F,m,level,opacity=.57):
 C.saveState();C.setFillAlpha(opacity)
 for r in m['regions']:
  if abs(level-r['level'])<.55:poly(F,r['footprint'],sectors[r['sector']],.4,'#'+''.join('%02x'%int(int(sectors[r['sector']][t:t+2],16)*opacity) for t in (1,3,5)))
 C.restoreState()
def core(F,m,level):
 for r in m['cores']+([m['lift']] if m.get('lift') else []):
  if any(abs(y-level)<.55 for y in r['levels']) and r.get('rings'):
   poly(F,r['rings'],G,1.7,'#6D512C');poly(F,r.get('serviceRings'),rust,1.2,rust)
def landscape(F,m):
 poly(F,m['deck'],te,.43,'#223E3D')
 for t in m['landscape']['terraces']:
  poly(F,t['rings'],mint,.5,'#354F34')
  path([F(v) for v in t['walk']],W,1.65)
 for t in m['landscape']['beds']:poly(F,t['rings'],mint,.4,'#6B9059')
def base(F,m):
 poly(F,[m['polygon']],L,.8,ink)
def plan(F,m,y):
 base(F,m)
 if y<3:
  for t in m['landscape']['terraces']:poly(F,t['rings'],mint,.5,'#27402D')
 if y>26:landscape(F,m)
 program(F,m,y)
 h='5.45' if y<3 else '14.75' if y<12 else '20.23' if y<26 else '34.75'
 cuts(F,read(m['name']+'-'+h),max(.7,F.s/3));core(F,m,y)
def stairs(F,m):
 for s in m['paths']:
  if s.get('kind')=='stair':
   path([F((x,z)) for x,y,z in s['points']],G,2)
   label(*F((s['points'][0][0],s['points'][0][2])),'UP',G,8)
def exits(F,q,draw=True):
 for r in q['routes']['records']:
  if draw:
   path([F(v) for v in r['path']],te if r['primary'] else G,2)
   if r['gap']:path([F(v) for v in r['path'][-2:]],rust,2,None,[3,3])
   path([F(r['target']),F(r['outside'])],blue,1.5,None,[4,2])
  label(*F(r['target']),r['id'],te if r['primary'] else G,10)
def key(y=718,north='→'):
 for i,(s,c) in enumerate(sectors.items()):
  x=43+i*155;area(x,y-10,14,10,c);text(x+20,y,s.title(),11,L)
 text(985,y,'Gold    stair / core          Blue    glazing          Green    open garden          N   '+north,11,L)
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
   path(pts,'#50451D',4,loop=True);path(pts,G,2.5,loop=True);label(*pts[2],v['id'],G)
 elif mode=='movement':
  for r in R['series']+R['landscapeRoutes']:
   if r['kind']=='cinematic':continue
   pts=[F3([i,j-4.9,k]) for i,j,k in r['points']]
   path(pts,'#10231F',4);path(pts,rust if r['kind']=='stair' else te,2.5)
def mapsite(F):
 for key,c in [('water','#143448'),('road','#263033'),('city','#455056')]:
  for r in site['triangles'].get(key,[]):poly(F,[r],c,.25,c)
 poly(F,[site['parcel']],G,1,'#23231B')
 for m in M:base(F,m);landscape(F,m);program(F,m,1.3)
 for l in site['layers']:poly(F,l['rings'],G,.6,'#896F44')
 for q in Q:exits(F,q)
def note(x,y,w,title,body):
 text(x,y,title,14,G,'B');return paragraph(x,y+22,w,body,12)
concept="""The Interface turns the distance between two existing Miami buildings into a workplace shared by five industries. At One Herald Plaza, the city arrives from the street while the bay draws people along the opposite edge. The exchange court gives these two movements a common address. A daytime appointment can begin here without bringing a visitor through a secure studio. In the evening, the same court can lead to a critique, a demonstration or a garden walk.

The project keeps the inherited L, U and V assemblies legible. The long gallery gathers work behind the depth of the letter returns. Glass occupies short, bounded gaps between them. The upper walk stays outside. In the stepped fields, the highest continuous bank carries pedestrians past planted pockets while the lower terraces offer places to stop. In the south, the tall lobby remains an orientation space. In the north, rooms held above the floor keep their existing boundaries.

Three cuts test the limits of this approach. At the southern corner, the garden meets a clinical design bench where visitors can see a demonstration through a screen. On the northern edge, an open critique table and a quieter consultation room share the same low roof. Inside the northern plate, a stair beside the gathering space joins software teams on two levels without consuming the entire opening.

A larger view is useful only when the work allows it. The proposal keeps sensitive discussions behind an acoustic return and uses the open floor for exchange. Each study therefore pairs its drawings with measurements of clear space, movement and sight. Those comparisons make the cost of a screen, a stair or a desk visible before the next design decision."""
def overview():
 head('The Interface','01     /     CONCEPT + PROCESS','A civic exchange between the street and Biscayne Bay')
 axo('Exchange',40,133,953,573)
 for i,line1 in enumerate(['01   Recover the two saved forms','02   Trace roof, return and terrace geometry','03   Test three occupied sections','04   Compare clear and furnished floors']):
  text(43+(i%2)*460,713+18*(i//2),line1,11,te,'B')
 y=144
 for par in concept.split('\n\n'):y=paragraph(1028,y,501,par,12.7,W,17.4)+15
 head('Workday and evening occupation','02     /     CLIENT','Assignment 3   /   Client C, Waterfront Work-Leisure Workplace     •     These attendance figures describe the project as a whole.')
 for i,(a,b,d) in enumerate([('Workday','400–500','Controlled benches, production and studios'),('Evening edge','~800','Court, gallery and public demonstration'),('Badge holders + visitors','~1,500','Access population across time')]):
  x=45+i*504;text(x,170,a,16,L);text(x,226,b,40,G,'B');area(x,250,[150,240,450][i],6,te);text(x,284,d,13,W)
 bar(42,319,1495);text(42,357,'Program priorities',21,W,'B')
 for i,s in enumerate(['OV','VC','CA','VI','CE']):text(308+i*75,398,s,13,L,'B',1)
 for j,(s,v) in enumerate(zip(sectors,['bio','finance','tech','shop','design','shared'])):
  y=441+j*45;text(43,y,s.title(),16,sectors[s],'B')
  for i,h in enumerate(Q[0]['profile'][v]):
   area(281+i*75,y-17,54,21,'#213135');area(281+i*75,y+4,54*h/5,2,sectors[s]);text(308+i*75,y,h,13,W,'B',1)
 text(45,714,'Priority from 1 to 5   /   Client preferences, separate from performance grades.',11,L)
 for j,(s,t) in enumerate([('Biotechnology and healthcare','Controlled bench work in N-01 and S-03. The S015 satellite supports dry review.'),('Finance','Confidential discussions stay off the public route. N-12 uses the suspended room only.'),('Technology','The N008 commons gives paired teams a shared table and a covered overlook.'),('Manufacturing','Keep prototype movements on the south gallery service side, clear of visitor queues.'),('Design','Critiques face the edge. The materials table and private consultation bay sit apart.'),('Shared infrastructure','N-07 reception, shared meeting tables, the Southern void lobby and the exchange court.')]):
  x=730;y=367+j*58;text(x,y,s,13,list(sectors.values())[j],'B');paragraph(x,y+18,790,t,12,W)
 head('One Herald Plaza','03     /     PUBLIC REALM','World positions retained    /    Gold perimeter from Miami model    /    North to the right    /    Bay below')
 F=fit([966,-2632,1465,-1644],38,135,1508,558,True)
 clip(38,135,1508,558);mapsite(F);gold(F)
 for pt,t in [((1016,-2300),'STREET'),((1424,-1875),'BISCAYNE BAY'),((1273,-2124),'EXCHANGE COURT'),((1146,-2342),'SOUTHERN'),((1129,-1887),'NORTHERN')]:label(*F(pt),t,W)
 C.restoreState();key()
 head('Three cuts through the waterfront','04     /     GOLD LOCATORS','The boxes define the full-height model extents. The small source fields and saved study contours remain inside the working drawings.')
 axo('Exchange',38,122,991,609)
 for i,v in enumerate(V):
  a,b,u,w=v['rect'];x=1070;y=173+177*i;text(x,y,v['id']+'    /    '+v['type'],19,G,'B')
  text(x,y+28,v['name'],16,W);text(x,y+57,f'X   {a} to {u}       Z   {b} to {w}       /       {u-a} × {w-b} ft',13,L)
  text(x,y+83,'Survey cut   '+str(v['angle'])+'°     /     '+v['reference']['typology'],12,te)
  bar(x,y+111,450)
 text(1070,708,'Y is vertical. Model cuts retain world coordinates.',12,L)
 head('Ground floor    /    Two public addresses','05     /     COMPOSITE PLAN','The four companion print tiles assemble at 1/20 inch = 1 foot. This key plan is reduced. Primary arrivals N4 and S4 face the court.')
 F=fit([1020,-2545,1385,-1745],40,132,1500,545,True)
 for m,q in zip(M,Q):
  plan(F,m,1.35);stairs(F,m);exits(F,q)
 for d in site['layers']:poly(F,d['rings'],G,.6,'#755E36')
 for pt,t in [((1190,-2128),'COURT'),((1292,-2350),'VOID LOBBY'),((1185,-1888),'SUSPENDED ROOM'),((1144,-1909),'FORUM')]:label(*F(pt),t,W)
 key(north='↑' if num in (6,7) else '→')
 for m,q in zip(M,Q):
  n=m['name'];head(n+'    /    Upper occupation','06     /     LEVELS','The 30.65 ft promenade wraps the enclosed upper Linear Edge Gallery. Gold marks vertical access. North points up.')
  z=-1920 if n=='Northern' else -2345
  for j,h in enumerate([10.65 if n=='Northern' else 1.4,30.65,16.65 if n=='Northern' else 20]):
   x=40+503*j;F=fit([1055,z-181,1348,z+181],x,142,478,483)
   if j==2 and n=='Southern':
    base(F,m);cuts(F,read(n+'-20.23'))
   else:plan(F,m,h);stairs(F,m)
   text(x,654,['Mezzanine    +10.65' if n=='Northern' else 'Lobby threshold    +1.40','Gallery    +30.65','Suspended room    +16.65' if n=='Northern' else 'Void lobby    cut at +20.23'][j],16,G,'B')
   paragraph(x,680,470,['Two stairs enter the existing overhead openings.' if n=='Northern' else 'Preserve the high lobby beside the controlled court entry.','The enclosed room stops short of the planted deck.','A compact private room occupies its inherited shell.' if n=='Northern' else 'This is a section through the tall space, without a new floor.'][j],11.5)
 key(north='↑' if num in (6,7) else '→')
 head('Massing and activity','07     /     AXONOMETRICS','Left    /    Occupied fit-out by sector with the main shell lifted away for visibility.     Right    /    Routes on the retained shell.')
 axo('Systems',37,129,746,457,'program');axo('Exchange',797,129,746,457,'movement')
 note(43,620,684,'Long rooms behind a broken edge','The long Northern plate supports paired work floors. The deeper Southern galleries hold fabrication behind the public arrival. Shell removal is a drawing convention.')
 note(805,620,709,'Paths and vertical connections','Green traces the court, terrace crowns and gallery walks. Orange traces internal stairs. Separate paths need a verified connection before they can serve as one accessible route.')
 key(north='↑' if num in (6,7) else '→')
 head('The garden is the walk','08     /     LANDSCAPE','T4 carries the main walk. Lower steps accommodate seating and planted edges. The deck is a separate elevated garden.')
 F=fit([1030,-2540,1365,-1750],40,128,1490,440,True)
 for m in M:
  base(F,m);landscape(F,m)
  for s in R['landscapeRoutes']:
   if s['building']==m['name'] and 'Upper landscaped' in s['name']:path([F((x,z)) for x,y,z in s['points']],te,2)
  for r in m['landscape']['shade']:poly(F,r['plan'],G,.6,G)
 for t in site['layers']:poly(F,t['rings'],G,1,'#A7874C')
 for i,m in enumerate(M[::-1]):
  x=42+767*i;text(x,584,m['name']+'     /     Four principal terraces',16,G,'B')
  for j,t in enumerate(m['landscape']['terraces']):
   text(x,610+21*j,t['id'].split('-')[1].title()+'    '+ '    /    '.join(f'{v:.2f}' for v in t['levels'])+' ft',12,W)
  paragraph(x,662,705,f"Deck area {m['landscape']['deck']['area']:,.0f} ft² including {m['landscape']['deck']['beds']:,.0f} ft² of beds. White lines follow the crown. Green traces exterior walks. Gold marks shade and the court. Keep stair access inside the gallery. The grade change between garden and deck remains unresolved.",12)

def safety():
 for m,q in zip(M,Q):
  n=m['name'];routes=q['routes'];head(n+'   /   Exit access','09     /     EGRESS   +   DISCHARGE','Sprinklered studio assumption     /     300 ft travel     /     149 ft remote separation     /     choice by approximately 100 ft     /     design review only')
  z=-1920 if n=='Northern' else -2345
  F=fit([1000,z-190,1390,z+190],42,140,630,565)
  for b in m['bands']:poly(F,b['contours'],line,.6,ink)
  program(F,m,1.3,.32);core(F,m,1.3);stairs(F,m)
  for r in routes['records']:path([F(v) for v in r['alternate']['path']],L,.7,None,[2,3])
  exits(F,q);label(*F((1048,z)),'STREET',L);label(*F((1377,z)),'BAY',blue)
  text(48,722,'Solid green   checked     /     gold   proposed     /     coral   gap     /     blue   discharge     /     dotted   alternate',10,L)
  x=694;text(x,165,'Travel from selected approaches',20,W,'B')
  for j,t in enumerate(['Exit','Primary','Gap','Alt. to','Alt. ft','Shared','Upper*','Outside','Trace']):text(x+j*92,203,t,11,G,'B')
  for i,r in enumerate(routes['records']):
   y=235+i*36;t=r['alternate'];bar(x,y-19,828)
   for j,v in enumerate([r['id'],r['distance'],r['gap'],n[0]+str(t['to']),t['distance'],r['common'],r['stair']['toExit'] if r.get('stair') else '—',r['discharge'],'checked' if r['primary'] else 'open']):
    text(x+j*92,y,format(v,'.1f') if type(v) in (float,int) else v,12,te if j==8 and r['primary'] else W)
  r=routes['pairs'][0];a,b=r['pair'];note(x,385,820,'Remote pair    /    '+n[0]+str(a)+' to '+n[0]+str(b)+f"    {r['d']:.1f} ft", 'Straight-line separation at the proposed thresholds exceeds the studio minimum for this pair. The remaining pairs span '+', '.join(f"{v['d']:.0f}" for v in routes['pairs'][1:])+' ft. Final distribution depends on occupied rooms and the number of required exits.')
  note(x,470,820,'What the distances include','The first three lines start near stairs or a lobby. The fourth follows the existing court arrival. Length includes the unbuilt last link to each target. Upper* adds stair travel and the connection from its landing. Outside is the separate proposed discharge leg. Shared is common path on the proposed traces. An early split cannot prove two independent choices.')
  note(x,572,820,'Threshold work still required','Coordinate wall openings, graded outfalls and two independent routes from each upper floor. Keep public court traffic away from deliveries, prototype carts and controlled laboratories. N072 and the suspended room need a separate continuous discharge test. Check accessible landings, clear widths, refuge, door swings, protected stairs and final discharge to a public way.')
  text(x,694,'A 1.44 ft camera probe tests passage only. A dashed alternate may cross unbuilt connections.',12,rust,'B')
 head('Bearing lines and service allowance','10     /     STRUCTURE + CORES','Existing edge supports and plates remain. Gold marks lifts and stair traces. Service strips are shown in coral within the shaft footprint.')
 for i,(m,q) in enumerate(zip(M,Q)):
  x=39+760*i;z=-1920 if i==0 else -2345;F=fit([1055,z-180,1348,z+180],x,138,315,368)
  base(F,m);cuts(F,read(m['name']+'-5.45'));core(F,m,1.35);stairs(F,m)
  x+=330;text(x,159,m['name'],17,G,'B')
  for j,h in enumerate(['Y ≈','Area','Core','Svc','+20%','30%']):text(x+64*j,201,h,11,L,'B')
  for k,r in enumerate(q['areas']):
   for j,h in enumerate(['level','gross','core','service','reserve','upper']):text(x+64*j,229+28*k,f"{r[h]:,.1f}" if h=='service' else f"{r[h]:,.0f}",11.5,W)
  paragraph(x,372,393,'Area uses scheduled occupied polygons as a preliminary proxy. Core is modeled lift footprint. Svc is integrated service area. +20% is additional reserve to reach the low target. 30% is the high total. All areas in ft².',12)
  paragraph(x,475,391,'Reserve the dry side of each lift for risers, toilets, protected stairs and servicing. Do not consume the garden walk or atrium edge.',11.8,te)
 note(43,580,693,'Structural proposition','Carry the plate on existing piers and edge walls. Frame new stair ends back to trimmed plate edges and check the two stringer bearings. Preserve both letter supports at each suspended room. Verify cantilevers, lateral stability, wind pressures and wet planter loads with an engineer.')
 note(805,580,699,'A planning deficit','The current shafts are a small fraction of the target. Protected stair footprints, mechanical rooms and gross floor takeoffs are unresolved. The isolated 42 ft² suspended room depends on its host floor. Verify the target per complete floor before allocating tenant area.')
 head('Original roof, occupied edge','11     /     ENVELOPE REVIEW','Read the opening from the source return. Retain the highest garden terrace as the walkway.')
 for i,n in enumerate(B):
  r=read(n+'-audit');x=40+i*758;img(n+'-overall',x,125,730,342);text(x,482,n,15,W,'B')
  for j,s in enumerate(r['summary']):
   text(x,507+j*21,f"{s['level'].title()}     {s['webs']} returns     /     {s['retained']} panes kept     /     {s['new']} new     /     {s['noPair']} unpaired     /     {s['blocked']} obstructed or too small",11.4,te)
  note(x,566,704,'Restoring the Flat-Deep roof' if not i else 'Keeping the void lobby open',('The reconstruction ceiling followed 15.25 and 11.25 ft fit-out heights on the mezzanine. Both 2B.2 and 2B.3 carried those exposed lids. The original roof now closes the missing portions at +20.65 ft. Its soffit leaves roughly 9.2 ft above the upper finish. Glazing and fixtures stop below it.' if not i else 'The gallery and lobby keep their inherited roof profiles. A partial return receives a recessed pane only between known bearings and clear of solid geometry. No cuts were made for glazing. Open deck edges are exterior. No evidence supports a new roof over the Vertical Void Lobby.'))
 text(42,713,'Source comparison only. The five referenced screenshots were unavailable. Unpaired returns and individual roof seams need visual confirmation.',12,rust)
def detailplan(v,i,x,y,w,h):
 a,b,u,r=v['rect'];F=fit(v['rect'],x+8,y+8,w-16,h-16)
 s=read(v['id']+'-cuts');clip(x,y,w,h)
 m=M[B.index(v['n'])];base(F,m);program(F,m,v['levels'][i],.38)
 cuts(F,s['low'][i],.64);cuts(F,s['plan'][i],1.32);core(F,m,v['levels'][i])
 poly(F,v['original'],G,.95);poly(F,v['field'],te,.52)
 for j,q in enumerate(s['lines']):
  cx,_,cz=q['origin'];d=q['rad'];path([F([cx+math.cos(d)*t,cz+math.sin(d)*t]) for t in (-200,200)],G if j else te,.9,None,[7,4])
 for route in R['series']:
  if not(route['name'].startswith(v['id']) and ('upper approach' if i else 'lower approach') in route['name']):continue
  pts=[F([xx,zz]) for xx,yy,zz in route['points']]
  path(pts,K,2.7);path(pts,te,1.2)
 path([F([xx,zz]) for xx,yy,zz in v['stair']['points']],rust,2.5)
 for j,t in enumerate(v['fittings']):
  if t['level']==v['levels'][i]:label(*F(t['bay']['point']),str(j+1),G,10)
 C.restoreState()
 text(x+9,y+14,f"Y   +{v['levels'][i]:.2f} ft",12,W,'B')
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
 cuts(F,(read(v['id']+'-parentCuts') if prior else q)['sections'][i],1.46)
 C.restoreState()
def grades(v,x,y,w):
 id=v['id'];rows=['saved','developed','furnished']
 text(x,y,'Published   /   refined    •    scores out of 100',15,G,'B')
 for j,c in enumerate(['Model','OV','VC','CA','VI']):text(x+j*w/5,y+31,c,11,te,'B')
 for i,r in enumerate(rows):
  f=id+'-'+r+'-evaluation';q=read(f) if Path(f+'.json').exists() else None
  yr=y+59+26*i;text(x,yr,r.capitalize(),11,W)
  if not q:continue
  for j,k in enumerate(['openVolume','visuallyConnected','circulationActivated','verticallyIntegrated']):
   def g(a):return '—' if q[a].get(k)==None else f"{q[a][k]:.1f}"
   text(x+(j+1)*w/5,yr,g('published')+' / '+g('refined'),11,W)
 text(x,y+144,'Centralized    /    pending confirmation for each floor',11,rust,'B')
titles=[
 ('From seating to clinical review','S015 begins outside. The gold saved study meets the stepped field and the Vertical Void Lobby. The extended cut reaches S-05 and its interior stair. The original S-03 controlled research suite remains further west. This satellite supports health-device consultation and dry testing only.','Visitors stop at the glazed bench. Staff enter the pocket return behind the screen. The upper prototype bench belongs to manufacturing. There is no new lab above the garden.','Preserve the tall letter faces and the long view across the planted field. Coordinate access control, clean finishes, extraction, hand washing and secure storage before any laboratory use.'),
 ('Critique at the water edge','The N072 study occupies the Flat-Deep Plate, about 103 ft from water in the survey. A low consultation room contains confidential reviews while the table faces the longer studio. An interior stair takes one side of the existing overhead opening.','The critique table sits behind a protected return. A pin-up rail and material library face the upper landing. The plate perimeter retains its own glazing. Linear Edge returns belong to the separate street gallery.','The original roof sets the limit. Removing desks at the stair leaves the landing clear. The fitted comparison still shows a substantial loss of continuous volume. Test a smaller review table before fixing occupancy.'),
 ('A commons within the plate','N008 links the software mezzanine to the lower research and technology interface. A stair takes the side of the existing opening and leaves a covered double-height slot. Keep the shared huddle accessible without taking visitors through private benches.','The lower table and upper forum are separate gathering candidates. N001 is the reception forum about 101 ft along the checked interior route. The two spaces are connected by a route and do not share one atrium.','A work screen and transom crossed the new stair landing. Removing them cleared the route. The unoccupied side of the opening contributes vertical air. The stair itself is excluded as proof of vertical integration.')]
def detail(v,j):
 id=v['id'];title,brief,route,end=titles[j];section=id+'    /    '+v['type'].upper()
 head(title,section+'     /     PLANS','Gold    saved study     /     teal    source cells and survey section     /     dashed gold    second section     /     coral    stair route     /     north up')
 for i in [0,1]:detailplan(v,i,42+i*558,137,537,545)
 x=1184;yy=note(x,160,344,'01     /     Inheritance',brief)
 yy=note(x,yy+25,344,'02     /     Threshold',route)
 for i,t in enumerate(v['fittings']):text(x,yy+28+i*26,str(i+1)+'     '+t['title']+'    /    '+t['space'],12,W)
 text(45,721,'Cut heights   +3.83 ft above each floor with low fittings superimposed. Green paths show checked approaches to the interior stair.',11,L)
 head(id+'    /    Section and enclosure',section+'     /     TECTONICS','A    Survey plane at '+str(v['angle'])+'°     /     B    Occupied cross section     /     Floor datums and the 20 ft band reference shown dashed')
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
   y=232+i*63+rs.index(r)*24
   for a,b in enumerate([k.title(),round(r['level'],2),r['continuous'],f"{r['volume']:,}",str(round(r['sightPct'],1))+'%',r['links'],r['double'],r['reachable']]):text(x+a*96,y,b,11.5,W)
  bar(x,y+15,750)
 note(43,368,657,'Reading the scores','OV   Open Volume      /      VC   Visually Connected      /      CA   Circulation Activated      /      VI   Vertically Integrated. Saved is the original crop. Prior is the 2B.3 interior. The developed stage retains partitions and removes loose fittings. The furnished stage includes task equipment. Results describe this cut only.')
 note(43,504,655,'Physical checks','Two-foot samples inside scheduled floor polygons require surface bearing and at least 7 ft of clear height. Field is the largest connected component in ft². Air integrates measured headroom over it. Sight samples same-level eye rays through glass. Links count unobstructed neighbour pairs. Tall counts covered area with 16 ft or more of clearance, excluding open sky.')
 note(765,505,736,'Gathering review','Reach is the connected floor area at the nearest sampled approach to each gathering focus. Directions with supported approaches within 8–12 ft occupy '+str(m['furnished'][0]['approachQuadrants'])+' quadrants below and '+str(m['furnished'][1]['approachQuadrants'])+' above. A quadrant is a screening observation. Independent approaches and a primary gathering space still require floor-by-floor confirmation.')
 note(765,632,738,'Consequence',end)
 text(45,691,'Full measurement records, algorithm versions and evidence geometry accompany each study.',11,L)

def closing():
 head('Review and handoff','12     /     COMPLETION REGISTER','Study models use the same Y-up world coordinates as the saved architecture. Rhino uses feet with Z up. GLB uses a metre conversion at the root.')
 for i,(k,r) in enumerate([
 ('Context   /   sheets 01–05','Concept, attendance, client priorities, gold locator plan, combined axonometric and ground plan. Use the separate four print tiles for measured work.'),
 ('Organization   /   sheets 06–09','Upper floors, use and circulation projections, stepped banks, exterior deck, rain gardens and the two court approaches.'),
 ('Engineering   /   sheets 10–13','Exit access, lifts, core reserves, roof and glazing comparisons. Only the checked segments are supported. No code or capacity approval.'),
 ('Detail   /   sheets 14–25','S015, N072 and N008. Two levels, two cuts with saved comparisons, east elevation, model view, perspectives and descriptor readings per study.'),
 ('Models   /   three sets','Open the independent Rhino, OBJ and GLB files. At 1:144 or 1:96, import all three STL components together in mm. Check minimum webs and supports, cut-plane edges and part unions before printing.'),
 ('Presentation   /   review only','Three 18-inch posters, camera sequences, site GLB and measured comparisons. Validate walk transitions, door locations and Centralized on each floor before final imagery or video.')]):
  x=43+(i%2)*755;y=171+(i//2)*141;note(x,y,695,k,r)
 bar(44,557,1490)
 note(43,589,707,'Source material','Assignment 3, Client C. Assignment 4, sections 2.2 and 2.3. The Interface architectural concept and the inherited sector priorities. Saved Northern 5012c4a1 and Southern 9071c4ff. Existing polygons and 60 / 40 / 20 ft bands retained. The model surface is the drawing reference.')
 note(797,589,715,'Outstanding decisions','Confirm the primary gathering area on every level, occupied room capacities, accessible routes, fire separation and public discharge. Coordinate enclosure joints, daylight, wind, moisture, services, suspended-room bearings and planting loads. N008 is an internal field adjacent to the earlier N018 opening.')
 C.save()
def posters():
 start('Posters',18,18)
 for j,v in enumerate(V):
  id=v['id'];t,brief,route,end=titles[j]
  head(id+'     /     '+t,v['type'].upper()+'     /     '+str(j+1).zfill(2),'One Herald Plaza   •   '+v['n']+' cluster    /    '+v['name'])
  img(id+'-interior',41,142,694,422);img(id+'-axon',749,141,506,325)
  paragraph(754,490,480,brief,13,W)
  detailplan(v,0,43,589,390,306);detailplan(v,1,451,589,390,306)
  img(id+'-exterior',854,597,403,260)
  text(44,918,'01    LOWER FLOOR',11,G,'B');text(456,918,'02    UPPER FLOOR',11,G,'B');text(861,918,'03    APPROACH',11,G,'B')
  bar(43,940,1210)
  sect(v,1,42,964,481,213);text(44,1200,'04    OCCUPIED SECTION',11,G,'B')
  note(578,989,666,'The architectural decision',end)
  m=Q[B.index(v['n'])]['comparisons'][id]['furnished']
  for i,d in enumerate(m):
   text(582,1109+31*i,f"Y   {d['level']:.2f}     /     {d['continuous']:,} ft² contiguous     /     {d['volume']:,} ft³ clear     /     {d['double']} ft² tall",14,te)
  text(580,1199,'Floor figures are physical samples. Centralized awaits review.',11,L)
 C.save()
def tile():
 start('Ground',44,22)
 area(0,0,A,H,K)
 text(52,74,'THE INTERFACE     /     ONE HERALD PLAZA     +     GROUND FLOOR',33,W,'B')
 text(A-58,74,'1/20 inch = 1 foot     /     Print at 100%     /     North   →',21,G,'B',2)
 bar(55,110,A-110)
 F=fit([1000,-2570,1400,-1710],0,0,A,H,True,3.6)
 for m,q in zip(M,Q):
  plan(F,m,1.35);stairs(F,m);exits(F,q)
  for r in m['regions']:
   if r['level']>2:continue
   x,y,z=r['camera']['eye'];label(*F([x,z]),r['id'],W,13)
 for l in site['layers']:poly(F,l['rings'],G,1.1,'#755E36')
 for pt,t in [((1238,-2113),'EXCHANGE COURT'),((1291,-2353),'VERTICAL VOID LOBBY'),((1160,-1900),'SUSPENDED ROOM ABOVE'),((1115,-1950),'RECEPTION'),((1188,-2430),'TERRACE'),((1174,-1870),'GARDEN')]:label(*F(pt),t,G,13)
 for i,(s,c) in enumerate(sectors.items()):area(62+i*256,1418,19,17,c);text(91+i*256,1434,s.title(),18,W)
 text(63,1476,'Gold   stairs + lifts     /     coral   services and proposed gaps     /     blue   glazing and discharge     /     green   gardens and checked arrivals',17,L)
 text(63,1515,'Section at world Y +5.45 ft. See dedicated egress sheets for unverified links.  Egress grades and accessible connections require separate review.',16,L)
 x=2450;y=1465
 for i in range(5):area(x+i*72,y,72,11,W if i%2==0 else G)
 for i in range(6):text(x+i*72,y+34,str(20*i),14,W,'B',1)
 text(x,y-18,'100 ft   /   5 inches',15,G,'B')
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
 closing();posters();
 if not Path('Ground-tiles.pdf').exists():tile()
 print('Complete',len(concept.split()))
