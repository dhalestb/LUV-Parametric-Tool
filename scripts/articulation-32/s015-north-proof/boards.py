import sys
from pathlib import Path
sys.path.insert(0,str(Path('scripts/articulation-32/s015-stair-review').resolve()))
from design import *
t=Path("tmp/s015-north-proof").resolve();out=t/"review";tz=tz4;seats=chairs
sys.path.insert(0,str(root/'s015-1'))
import sheets as p
import pymupdf as f
p.PKG=t/'layout';p.LINKS=p.PKG/'Links';p.EXP=out/'Sheets';p.S.TMP=t/'sheetbuild'
for q in (p.PKG,p.LINKS,p.EXP,p.S.TMP):q.mkdir(exist_ok=True,parents=True)
p.HEADER='THE INTERFACE     /     LINEAR EDGE GALLERY     /     S015'
class NorthernProof(p.Board):
 def title(self,keyword,rest):
  super().title('NORTHERN CLUSTER',rest)
 def put_para(self,x,y,w,s,style='Body'):
  pdf=f.open(t/'input'/'S015-Northern-Cluster-Boards.pdf')
  lines=[r for pg in pdf for block in pg.get_text('dict',flags=0)['blocks'] for ll in block['lines'] for r in ll['spans'] if r['size']==12 and abs(r['origin'][0]-x)<.5 and y-.05<r['origin'][1]<y+46]
  rows=[r['text'] for r in sorted(lines,key=lambda r:r['origin'][1])]
  assert ' '.join(rows)==s,(rows,s)
  self.put_lines(x,y,rows,style,width=w+2)
 def diagram(self,key,x,y,w,h,draw):
  # Collect the live labels only. Reuse the exact previous linked art.
  draw(p.S.Canvas(w,h))
  filename='%s-%s.pdf'%(self.name,key)
  path=p.LINKS/filename
  p.shutil.copyfile(t4/'layout'/'Links'/filename,path)
  self.page.show_pdf_page(f.Rect(x,y,x+w,y+h),f.open(str(path)),0)
  self.items.append(dict(t='link',kind='pdf',path=path,x=x,y=y,w=w,h=h,nat=(w,h),scale=1.0,off=(0,0),layer='Illustrations'))
  self.links.append(dict(file=path.as_posix(),vector=True,placedIn=[round(w/72,3),round(h/72,3)]))
G=p.GOLD;W=p.W_;I=p.ICE;BK='#111A1E';C='#71BEDA';D='#095775';DK='#073C52';P='#B9BEC6'
names=['S015-01-Plan','S015-02-Section','S015-03-Cutaway']
def begin(j,label,line):
 global s
 s=NorthernProof(names[j-1],' - '+label)
 s.put_text(36,89,line,'Label')
 s.put_text(1548,89,'INSET STUDY     /     FOR REVIEW       +       0'+str(j),'Note',align=2)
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
 for h in [newdeck]:shape(h,'#F1D190',G,.9)

 # Existing shaft in its measured orientation
 wall=sh.MultiPoint(T[K==130].reshape(-1,3)[:,::2]).convex_hull
 shape(wall,DK,I,.75);shape(wall.buffer(-.395),'#102D39',C,.5)
 line([(shaftX(-1.11),-1.11),(shaftX(2.39),2.39)],G,3,[5,2.4])
 line([(-17.62,3.98),(-13.88,4.12)],W,1)
 pt(*P0(-15.6,.5),'LIFT',W,1)
 pt(*P0(-7.1,.5),'Proposed lift lobby',BK,1)
 for j in [0,1]:
  rows,ps,pitch=scheme(j);hidden='#0F2731'
  for k,h,y in steps(j):
   high=k>=35
   shape(h,hidden if high else '#F1D190','#7295A6' if high else BK,.53,[3,2] if high else None)
  for k,h in enumerate(pads4(j)):
   if k==0:continue
   shape(h,hidden if k>2 else '#DDAF63','#7295A6' if k>2 else '#8B6224',.8,[3,2]if k>2 else None)
  def sp(u,z):return P0(*coords(j,u,z))
  for k,(u,z,d) in enumerate(rows):
   end=u+d*(Fq[k]-1)*pitch
   a1=sp(u+d*.42,z);a2=sp(end-d*.35,z)
   col=I if k==3 else DK
   if k==2:col=I
   p.arrow(c,a1,a2,col,1.95,8.8)
   if k==2:c.line([a1,sp(u-7*pitch,4)],DK,1.95)
   if k==0:c.line([(a1[0]+3*np.cos(b),a1[1]+3*np.sin(b))for b in np.linspace(0,2*np.pi,23)],col,1.3,close=True)
  u=ps[2][0];c.line([sp(u-.38,0),sp(u+1.9,0),sp(u+1.9,4),sp(u-.38,4)],DK,1.6)
  for k,z in [(0,0),(3,4)]:
   v1,v2=ps[1 if k==0 else 3][:2]
   c.line([sp(v1-.3,z),sp(v2+.33,z)],DK if not k else I,1.6)
  for dx in [-.15,.15]:c.line([sp(u-7*pitch+dx-.5,2.1),sp(u-7*pitch+dx+.5,5.9)],W,1.1)
  xt=19.2 if not j else -25
  pt(*P0(xt,-10.52 if not j else 3.06),'F%d     /     UP from fabrication'%(j+1),W,1)
  pt(*P0(xt,-1.01 if not j else 12.72),'F%d     /     UP to inspection'%(j+1),W,1)
 for q in guards4:line(q,'#865C20',1.36)
 for x,z,d in seats:
  shape(box(x-.72,z-.72,x+.72,z+.72),D,DK,.45)
  line([(x-.68,z+.62*d),(x+.68,z+.62*d)],C,1.4)
 for x in tableXs:
  shape(box(x-3.75,tz-1.4,x+3.75,tz+1.4),W,'#956622',1.1)
  for d in (-1.98,1.98):
   shape(box(x+d-.9,tz-.64,x+d+.9,tz+.64),'#A1C6D3')
   shape(box(x+d-.69,tz-.215,x+d-.11,tz+.215),'#B78023')
 pt(*P0(14,6.91),'Shared passage',BK,1)
 pt(*P0(14.5,15.97),'Design review     /     +16.20 ft',BK,1)
 for x,dir0 in [(-42,1),(39,-1)]:
  xx,yy=P0(x,11.65);line([(x,11.65),(x+dir0*1.45,11.65)],W,.8,[5,2,1,2])
  pt(xx,yy+16,'A',W,1);p.arrow(c,(xx,yy),(xx,yy-20),W,1.2,5)
 tag(c,(669,146),'Fabrication benches below',[(669,156),(748,156),P0(4.7,1.3)],I)
 line([(-7.2,17.15),(-7.2,18.45),(35.5,18.45),(35.5,17.15)],P,.55)
 pt(*P0(14.15,19.45),'42.7 ft overall',W,1)
 for x,col,label in [(885,I,'Existing'),(988,G,'Proposed')]:
  c.rect(x,80,17,6,col);pt(x+25,88,label)
 pt(1104,88,'Dashed treads above',P)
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
 polys(c,ep,newdeck,G,'#FFD87A',1)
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
 p.caption(s,1221,700,325,'FROM WORKSHOP TO GALLERY','A passage links the two stair landings. Alongside it, the review tables give staff a place to meet between fabrication below and inspection above.')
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
  for k,h,y in steps(j):polys(c,gk,h,None,I,.42)
 polys(c,gk,newdeck,G,'#FFE187',.65)
 c.line([gk(-42,11.65),gk(39,11.65)],BK,1.72)
 for x in [-42,39]:
  a,b=gk(x,11.65);p.arrow(c,(a,b),gk(x,-.4),BK,1.4,4)
  pt(a+(-4 if x<0 else 7),b+10,'A',W,1)
 c.rect(1268,379,17,6,G);pt(1293,386,'Proposed studio above')
def board2():
 begin(2,'OCCUPIED SECTION','SECTION A     /     THROUGH THE REVIEW TABLES     /     3/16 IN = 1 FT')
 s.image(t4/'section.png',36,110,1134,567)
 P0=lambda x,y:(36+(43+x)*13.5,110+(40.5-y)*13.5)
 def drawing(c):
  def stripe(h,y,H,color):
   for q in sh.get_parts(h.intersection(LineString([(-42,11.65),(39,11.65)]))):
    if q.length>.002:
     x1=q.bounds[0];x2=q.bounds[2]
     c.rect(*P0(x1,y+H),(x2-x1)*13.5,H*13.5,color)
  stripe(newdeck,F-1,1,G);stripe(floor,1.025,.19,W);stripe(ceil,24.985,.16,W)
  stripe(slab,30.122,.531,W);stripe(up,30.493,.19,I)
  for a,b in beams:stripe(beamshape(a,b),14.01,1.187,'#BD8437')
  for x in tableXs:stripe(box(x-3.75,tz-1.4,x+3.75,tz+1.4),F+2.39,.16,W)
  for y,vv,note in [(30.653,'+30.65 ft','Inspection'),(24.985,'+24.99 ft','Ceiling'),(16.197,'+16.20 ft','Design review'),(1.185,'+1.19 ft','Fabrication')]:
   py=P0(37,y)[1];color=G if y==F else I
   c.line([(1144,py),(1238,py)],color,.62);c.rect(1144,py-1.6,3.2,3.2,color)
   pt(1152,py-6,vv,color);pt(1152,py+15,note,W)
  for x,col,label in [(837,W,'Cut floor or ceiling'),(1004,G,'Proposed studio')]:
   c.rect(x,80,17,6,col);pt(x+25,88,label)
  groundkey(c)
 pt(1548,675,'Both stairs intersect the workshop ceiling. Lift access and independent exit routes remain unresolved.',P,2)
 s.diagram('cut',0,0,1584,792,drawing)
 p.caption(s,1268,422,273,'OVERLOOKING THE WORKSHOP','The open edge of the studio gives designers a view of how technicians fit parts together at the benches below.')
 p.caption(s,1268,536,273,'AT THE TURN','Halfway up each stair, the landing opens onto the review studio. Two more flights rise toward the inspection gallery.')
 p.bar(s,13.5,36,702)
 p.caption(s,393,700,341,'FABRICATION','Technicians build and test prototypes on the ground floor. The studio steps back from the benches to preserve the height of the workshop.')
 p.caption(s,783,700,340,'DESIGN REVIEW','At two shared tables, designers and technicians compare a prototype with its drawings while assembly continues below.')
 p.caption(s,1196,700,350,'PROTOTYPE INSPECTION','In the upper gallery, technicians compare the finished part with a reference sample and report any differences to the design team.')
 done(2)
def board3():
 begin(3,'AT THE LANDING','CUTAWAY     /     FROM THE WORKSHOP TO THE GALLERY     /     NOT TO SCALE')
 s.image(t4/'axon.png',158,101,1267.68,572.50)
 def aux(c):
  for x,text0,color in [(36,'Existing',I),(148,'Proposed',G)]:
   c.rect(x,133,25,7,color);pt(x+33,141,text0)
  tag(c,(56,296),'F2     /     Stair beside the lift',[(56,306),(267,306),(551,330)],I)
  tag(c,(1364,269),'F1     /     Stair to inspection',[(1364,279),(1285,279),(1080,334)],G)
  tag(c,(1350,548),'Fabrication benches',[(1350,558),(1260,558),(1084,534)],I)
  pt(1548,665,'The cutaway omits the exterior walls, ceiling and most of the upper floor to show how the stairs meet the studio.',P,2)
 s.diagram('key',0,0,1584,792,aux)
 p.caption(s,36,700,448,'FAMILY CONSULTATION','At the glass counter, a designer shows a family how the device works. A screened table nearby offers privacy to discuss changes.')
 p.caption(s,557,700,451,'HEALTHCARE & MANUFACTURING','Medical device designers and manufacturing technicians meet at the landing to decide whether to revise a part or send it upstairs for inspection.')
 p.caption(s,1078,700,464,'EVENING ON THE WATERFRONT','The waterfront terrace could host evening demonstrations. Visitors could see how a device works while the workshop and consultation rooms remain private.')
 done(3)
if __name__=='__main__':
 board1();board2();board3()
 doc=f.open()
 for j in (1,2,3):doc.insert_pdf(f.open(t/f'p{j}.pdf' if 'proof' in sys.argv else p.EXP/(names[j-1]+'.pdf')))
 doc.save(out/'S015-Northern-Cluster-Boards.pdf',deflate=True,garbage=4)
