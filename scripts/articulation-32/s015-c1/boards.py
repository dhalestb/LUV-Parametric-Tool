from pathlib import Path
import sys
import section_visibility as visibility
sys.path.insert(0,str(Path('scripts/articulation-32/s015-stair-review').resolve()))
from layout6 import *
t=Path("tmp/s015-c1").resolve();out=t/"review";tz=tz4;seats=chairs
sys.path.insert(0,str(root/'s015-1'))
import sheets as p
import pymupdf as f
p.PKG=t/'layout';p.LINKS=p.PKG/'Links';p.EXP=out/'Sheets';p.S.TMP=t/'sheetbuild'
for q in (p.PKG,p.LINKS,p.EXP,p.S.TMP):q.mkdir(exist_ok=True,parents=True)
p.HEADER='THE INTERFACE     /     LINEAR EDGE GALLERY     /     S015'
class NorthernProof(p.Board):
 def title(self,keyword,rest):
  super().title('NORTHERN CLUSTER',rest)
G=p.GOLD;W=p.W_;I=p.ICE;BK='#111A1E';C='#71BEDA';D='#095775';DK='#073C52';P='#B9BEC6'
names=['S015-01-Plan','S015-02-Section','S015-03-Cutaway']
def begin(j,label,line):
 global s
 s=NorthernProof(names[j-1],' - '+label)
 s.put_text(36,89,line,'Label')
 s.put_text(1548,89,'OPTION C.1     /     FOR REVIEW       +       0'+str(j),'Note',align=2)
def done(j):
 s.items.sort(key=lambda item:item['t']=='text')
 if 'proof'in sys.argv:
  s.finish();s.save(t/f'p{j}.pdf')
 else:
  a=s.write();print(j,a['report']['checks'])
 s.page.get_pixmap(matrix=f.Matrix(.78,.78)).save(t/f'p{j}.png')
def pt(x,y,txt,col=W,al=0):s.put_text(x,y,txt,'Label',al,col=col)
def tag(c,a,h,path,col=W):
 pt(*a,h,col)
 c.line(path,col,.64)
 x,y=path[-1];c.rect(x-1.5,y-1.5,3,3,col)
def polys(c,P0,shape,fill,stroke=None,lw=.5,dash=None):
 for a in sols(shape):
  c.line([P0(*q)for q in a.exterior.coords],stroke,lw,dash,True,fill)
def plan(c):
 def P0(x,z):return (792+18*x,326+18*z)
 def line(q,col,l=.6,d=None):c.line([P0(*a) for a in q],col,l,d)
 def shape(q,col,st=None,w=.45,d=None):polys(c,P0,q,col,st,w,d)
 for j,a in bays.items():
  if j not in [7,13]:continue
  for nm in ['work','rack']:
   v0=a[nm].intersection(box(-39,-11,39,18))
   if v0.area>.2:shape(v0,'#0B1E28','#355563',.5,[3,2])
 for h in [deck]:shape(h,'#F1D190',G,.9)

 shape(shaft,DK,I,.75);shape(inside,'#102D39',C,.5)
 shape(car,None,I,.75)
 line([(-12.52,-.85),(-12.52,2.65)],G,3)
 pt(*P0(-15.6,1.06),'LIFT',W,1)
 pt(*P0(-6.7,1.02),'Lift lobby',BK,1)
 for j,st in enumerate(stairs):
  for k,(q,lev) in enumerate(st.t[0]+st.t[1]):
   shape(q,'#F1D190',BK,.53)
  for k in (1,2):shape(st.p[k],'#E2B66A','#8B6224',.76)
  for m,(q,level)in enumerate(st.t[2]):
   ishigh=m>=7
   shape(q,'#1E2527'if ishigh else '#F1D190',G if ishigh else BK,.56,[3,2] if ishigh else None)
  q=st.p[3].intersection(box(-50,st.rows[2][1]-1.90,60,20))
  shape(q,'#1E2527',G,.65,[3,2])
  for k,(a,z,d)in enumerate(st.rows[:3]):
   end=a+d*(st.count[k]-1)*pitch
   h1=P0(a+d*.30,z);h2=P0(end-d*.38,z)
   p.arrow(c,h1,h2,DK if k!=2 else G,1.9,8.6)
   if k==2:
    line([(a,z),(a-7*pitch,z)],DK,1.9)
    for dx in [-.14,.14]:line([(a-7*pitch+dx-.52,z-1.9),(a-7*pitch+dx+.52,z+1.9)],W,1.32)
   if k==0:c.line([(h1[0]+3*np.cos(b1),h1[1]+3*np.sin(b1))for b1 in np.linspace(0,2*np.pi,23)],DK,1.15,close=True)
  c0=st.rows[1][1];v0=st.rows[2][1];xx=st.rows[2][0]
  line([(xx-.38,c0),(xx+1.9,c0),(xx+1.9,v0),(xx-.25,v0)],DK,1.55)
  b1=st.p[1].bounds
  line([(b1[0]-.35,st.rows[0][1]),(b1[2]+.38,c0)],DK,1.55)
  pt(*P0(15.8 if not j else -28.6,-12.2 if not j else 3.15),'F%d     /     UP from fabrication'%(j+1),W,1)
  pt(*P0(21 if not j else -23,-.92 if not j else 12.92),'F%d     /     UP to inspection'%(j+1),W,1)
 for q in guards6:line(q,'#865C20',1.36)
 for x,z,d in sit6:
  shape(sq(x,z,1.48,1.48),D,DK,.45)
  line([(x+.62*d,z-.68),(x+.62*d,z+.68)],C,1.4)
 for x in (9,24):
  shape(sq(x,12,2.8,6.4),W,'#956622',1.1)
  for z in (10.4,13.6):
   shape(sq(x,z,1.34,1.85),'#A1C6D3')
   shape(sq(x,z,.58,.43),'#B78023')
 pt(*P0(16.5,6.99),'Shared passage',BK,1)
 pt(*P0(16.5,13.15),'Design review',BK,1)
 pt(*P0(16.5,14.07),'+16.20 ft',BK,1)
 for x,dir0 in [(-42,1),(39,-1)]:
  xx,yy=P0(x,11.34);line([(x,11.34),(x+dir0*1.45,11.34)],W,.8,[5,2,1,2])
  pt(xx,yy+16,'A',W,1);p.arrow(c,(xx,yy),(xx,yy-20),W,1.2,5)
 tag(c,(669,146),'Fabrication benches below',[(669,156),(748,156),P0(4.7,1.3)],I)
 line([(-7.2,17.15),(-7.2,18.45),(35.5,18.45),(35.5,17.15)],P,.55)
 pt(*P0(14.15,19.45),'42.7 ft overall',W,1)
 for x,col,label in [(885,I,'Existing'),(988,G,'Proposed')]:
  c.rect(x,80,17,6,col);pt(x+25,88,label)
 pt(1104,88,'Dashed treads above',P)
 pt(36,614,'UPPER RETURN     /     BOTH STAIRS',G)
 pt(36,632,'Above the break, the last flight doubles back')
 pt(36,648,'over the lower flights to meet the gallery.')
 for z0 in [620,642]:
  for ix in range(8 if z0==620 else 16):c.rect(372+5*ix,z0,5,17,'#F1D190',BK,.4)
 c.rect(351,620,21,39,'#E2B66A')
 p.arrow(c,(451,650),(366,650),DK,1.35,5)
 c.line([(366,650),(361,650),(361,628),(371,628)],DK,1.35)
 p.arrow(c,(371,628),(411,628),DK,1.35,5)
 pt(425,632,'UP',G)
 site(c)
def site(c):
 # Reference drawing 02. Keep the site triangles, footprints, terraces, and exchange. Omit selection and egress overlays.
 pg=f.open(g.v/'b1/Review.pdf')[1];d=pg.get_drawings()
 def loc(a,b):return (36+(a-37)*55/170,153+(b-146)*55/170)
 for j in [*range(3,72),72,73,123,128,136,141,142,176,*range(183,188),194,197]:
  vv=d[j]
  if not vv['fill']:continue
  col=('#101E24' if j<71 else '#203E4B'if j in (71,136)else '#2B6274' if j>=183 else '#325766')
  path=[]
  def finish():
   if len(path)>2:c.line(path,('#708991'if j>=71 else col),.38,close=True,fill=col)
  for it in vv['items']:
   if it[0]!='l':continue
   if not path or path[-1]!=loc(*it[1]):
    finish();path=[loc(*it[1])]
   path.append(loc(*it[2]))
  finish()
 def ep(x,z):
  a,b=world([x,z]);return loc(590-(b+2140)*72/55,397+(a-1210)*72/55)
 polys(c,ep,floor,'#417182',I,.75)
 polys(c,ep,deck,G,'#FFD87A',1)
 ax,ay=ep(14,10)
 c.line([(ax+14*np.cos(b),ay+14*np.sin(b))for b in np.linspace(0,6.283,36)],G,1,close=True)
 c.line([(ax+10,ay-10),(ax+28,ay-28),(424,ay-28)],G,.78)
 pt(36,124,'ONE HERALD PLAZA    /    MIAMI',G);pt(385,124,'SITE     /     1 IN = 170 FT',P,2)
 pt(213.4,148,'Street',W,1)
 pt(202,328,'Biscayne Bay',I,1)
 pt(434,ay-25,'S015     /     NORTHERN CLUSTER',G)
 for k,h in enumerate(['The studio sits at the corner','of the Linear Edge Gallery by','the stepped waterfront walk.']):pt(434,ay-3+k*16,h)
def board1():
 begin(1,'STUDIO PLAN','HEALTHCARE & MANUFACTURING     /     MEDICAL DEVICE REVIEW     /     MIDDLE FLOOR     /     1/4 IN = 1 FT')
 s.diagram('plan',0,0,1584,792,plan)
 p.bar(s,18,36,702)
 p.caption(s,475,700,321,'MEDICAL DEVICE DESIGN','Families need privacy to discuss a device with the healthcare team. Technicians need to move prototypes without crossing the visitor queue.')
 p.caption(s,843,700,327,'PROTOTYPE REVIEW','Designers and technicians lay a sample beside its drawing to check how the parts fit and mark revisions together.')
 p.caption(s,1221,700,325,'FROM WORKSHOP TO GALLERY','The stairs turn at opposite ends of the studio. Chairs pull back to the sides of the tables, leaving a clear passage between landings.')
 done(1)
def groundkey(c):
 def gk(x,z):
  a,b=world([x,z]);return 1405+(a-1167)*1.2,257+(b+2415)*1.2
 pt(1268,122,'GROUND FLOOR    /    1 IN = 60 FT',G)
 def direct(x,z):return 1405+(x-1167)*1.2,257+(z+2415)*1.2
 rec=next(h for h in rd(g.v/'b1/Floors.json')if h['name']=='Southern' and h['level']<2)
 for ring in rec['rings']:polys(c,direct,Polygon(ring).buffer(0),'#283943','#627681',.48)
 for k in ['coreRings','serviceRings','flow']:
  for ring in rec[k]:
   if len(ring)>2:polys(c,direct,Polygon(ring).buffer(0),'#384F5B','#637B84',.38)
 polys(c,gk,floor,'#586870','#BDC6C9',.8)
 for j,h in bays.items():
  for n in ('work','rack'):polys(c,gk,h[n].intersection(floor),'#A2BAC0',BK,.3)
 for j in range(2):
  for run in stairs[j].t:
   for h,y in run:polys(c,gk,h,None,I,.42)
 polys(c,gk,deck,G,'#FFE187',.65)
 c.line([gk(-42,11.34),gk(39,11.34)],BK,1.72)
 for x in [-42,39]:
  a,b=gk(x,11.34);p.arrow(c,(a,b),gk(x,-.4),BK,1.4,4)
  pt(a+(-4 if x<0 else 7),b+10,'A',W,1)
 c.rect(1268,379,17,6,G);pt(1293,386,'Proposed studio above')
def board2():
 visibility.check_asset(t/'section.png','section')
 begin(2,'OCCUPIED SECTION','SECTION A     /     THROUGH THE REVIEW TABLES     /     3/16 IN = 1 FT')
 s.image(t/'section.png',36,110,1134,567)
 P0=lambda x,y:(36+(43+x)*13.5,110+(40.5-y)*13.5)
 def drawing(c):
  def stripe(h,y,H,color):
   for q in sh.get_parts(h.intersection(LineString([(-42,11.34),(39,11.34)]))):
    if q.length>.002:
     x1=q.bounds[0];x2=q.bounds[2]
     c.rect(*P0(x1,y+H),(x2-x1)*13.5,H*13.5,color)
  stripe(deck,F-1,1,G);stripe(floor,1.025,.19,W);stripe(ceiling6,24.985,.16,W)
  stripe(slab,30.122,.531,W);stripe(upper6,30.493,.19,I)
  for a,b in bars6:stripe(beamshape(a,b),14.01,1.187,'#BD8437')
  for q in desks:stripe(q,F+2.39,.16,W)
  for y,vv,note in [(30.653,'+30.65 ft','Inspection'),(24.985,'+24.99 ft','Ceiling'),(16.197,'+16.20 ft','Design review'),(1.185,'+1.19 ft','Fabrication')]:
   py=P0(37,y)[1];color=G if y==F else I
   c.line([(1144,py),(1238,py)],color,.62);c.rect(1144,py-1.6,3.2,3.2,color)
   pt(1152,py-6,vv,color);pt(1152,py+15,note,W)
  for x,col,label in [(837,W,'Cut floor or ceiling'),(1004,G,'Proposed studio')]:
   c.rect(x,80,17,6,col);pt(x+25,88,label)
  groundkey(c)
 pt(1548,675,'Each stair folds back above the lower flights to reach the inspection gallery.',P,2)
 s.diagram('cut',0,0,1584,792,drawing)
 p.caption(s,1268,422,273,'OVERLOOKING THE WORKSHOP','The open edge of the studio gives designers a view of how technicians fit parts together at the benches below.')
 p.caption(s,1268,536,273,'AT THE TURN','F2 shares its landing with the lift lobby. A new middle stop brings visitors directly to the review tables.')
 p.bar(s,13.5,36,702)
 p.caption(s,393,700,341,'FABRICATION','Technicians build and test prototypes on the ground floor. A pair of beams carries the landing over the end bench, leaving room to work below.')
 p.caption(s,783,700,340,'DESIGN REVIEW','At two shared tables, designers and technicians compare a prototype with its drawings while assembly continues below.')
 p.caption(s,1196,700,350,'PROTOTYPE INSPECTION','In the upper gallery, technicians compare the finished part with a reference sample and report any differences to the design team.')
 done(2)
def board3():
 begin(3,'AT THE LANDING','CUTAWAY     /     FROM THE WORKSHOP TO THE GALLERY     /     NOT TO SCALE')
 s.image(t/'axon.png',158,101,1267.68,572.50)
 def aux(c):
  for x,text0,color in [(36,'Existing',I),(148,'Proposed',G)]:
   c.rect(x,133,25,7,color);pt(x+33,141,text0)
  tag(c,(56,296),'F2     /     Stair beside the lift',[(56,306),(267,306),(520,301)],G)
  tag(c,(1364,269),'F1     /     Stair to inspection',[(1364,279),(1285,279),(1052,334)],G)
  tag(c,(1350,548),'Fabrication benches',[(1350,558),(1260,558),(1079,528)],I)
  pt(1548,665,'The cutaway omits the exterior walls, ceiling and most of the upper floor to show how the stairs meet the studio.',P,2)
 s.diagram('key',0,0,1584,792,aux)
 p.caption(s,36,700,448,'FAMILY CONSULTATION','A family can arrive by lift for a fitting while the device is still being developed. Private discussions stay in the consultation rooms.')
 p.caption(s,557,700,451,'HEALTHCARE & MANUFACTURING','Medical device designers and manufacturing technicians meet at the landing to decide whether to revise a part or send it upstairs for inspection.')
 p.caption(s,1078,700,464,'EVENING ON THE WATERFRONT','The waterfront terrace could host evening demonstrations. Visitors could see how a device works while the workshop and consultation rooms remain private.')
 done(3)
if __name__=='__main__':
 board1();board2();board3()
 doc=f.open()
 for j in (1,2,3):doc.insert_pdf(f.open(t/f'p{j}.pdf' if 'proof' in sys.argv else p.EXP/(names[j-1]+'.pdf')))
 doc.save(out/'S015-C1-Boards.pdf',deflate=True,garbage=4)
