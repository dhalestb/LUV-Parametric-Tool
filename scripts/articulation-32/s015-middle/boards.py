from proof import *
sys.path.insert(0,str(root/'s015-1'))
import sheets as p
import pymupdf as f
p.PKG=t/'layout';p.LINKS=p.PKG/'Links';p.EXP=out/'Sheets';p.S.TMP=t/'sheetbuild'
for q in (p.PKG,p.LINKS,p.EXP,p.S.TMP):q.mkdir(exist_ok=True,parents=True)
p.HEADER='THE INTERFACE     /     SOUTHERN CLUSTER     /     S015     /     FEASIBILITY'
G=p.GOLD;W=p.W_;I=p.ICE;BK='#111A1E';C='#71BEDA';D='#095775';DK='#073C52';P='#B9BEC6'
names=['M015-01-Plan','M015-02-Section','M015-03-Cutaway']
def begin(j,label,line):
 global s
 s=p.Board(names[j-1],' - '+label)
 s.put_text(36,89,line,'Label')
 s.put_text(1548,89,'OPTION B     /     FOR REVIEW       +       0'+str(j),'Note',align=2)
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
 for h in (room,bridge,side,gap,cap):shape(h,'#F1D190',G,.9)
 for h in land:shape(h,'#BAD6DE',I,.5)
 # Existing shaft in its measured orientation
 wall=sh.MultiPoint(T[K==130].reshape(-1,3)[:,::2]).convex_hull
 shape(wall,DK,I,.75);shape(wall.buffer(-.395),'#102D39',C,.5)
 line([(shaftX(-1.11),-1.11),(shaftX(2.39),2.39)],G,3,[5,2.4])
 line([(-17.62,3.98),(-13.88,4.12)],W,1)
 pt(*P0(-15.6,.5),'LIFT',W,1)
 pt(*P0(-7.1,.5),'Proposed lobby',BK,1)
 for j,hs in enumerate(alt):
  for k in list(range(53))+[54,55]:
   a=st[j]['tread'][k];obj=hs['switchback tread '+str(k)]if k<53 else hs['turning tread' if k==54 else 'upper arrival landing']
   hide=34<=k<=52 or k==55
   shape(hull(obj),'#0B1E28' if hide else ('#EFD091' if not j and k!=55 else '#B2CCD6'), '#688B99' if hide else BK,.62 if not hide else .48,[3,2.5]if hide else None)
  x0,z0=((32.78,-8)if j==0 else(-7.45,5.68))
  line([(x0,z0),(x0,z0+4)],D,1.35)
  for m,label in enumerate(['DOWN','UP']):
   z=z0+4*m;a1=P0(x0,z);a2=P0(x0-5.4,z)
   p.arrow(c,a1,a2,DK,1.75,7.5);c.rect(a1[0]-1.8,a1[1]-1.8,3.6,3.6,DK)
   xp=(16.3 if not j else -24.7)
   if m==0:
    pt(*P0(xp,z-2.45),'F%d    /    DOWN to fabrication'%(j+1),W,1)
   else:pt(*P0(xp,z+2.92),'F%d    /    UP to inspection'%(j+1),W,1)
  xx=fx(24.876)if not j else -16.86
  for q in [-.13,.12]:line([(xx+q-.48,z0+2.1),(xx+q+.46,z0+5.9)],W,1.1)
 for q in guards:line(q,'#815B23',1.26)
 for x,z,d in seats:
  shape(box(x-.72,z-.72,x+.72,z+.72),D,DK,.45)
  line([(x-.68,z+.62*d),(x+.68,z+.62*d)],C,1.4)
 for x in tableXs:
  shape(box(x-3.75,tz-1.4,x+3.75,tz+1.4),W,'#956622',1.1)
  for d in (-1.98,1.98):
   shape(box(x+d-.9,tz-.64,x+d+.9,tz+.64),'#A1C6D3')
   shape(box(x+d-.69,tz-.215,x+d-.11,tz+.215),'#B78023')
 pt(*P0(14,6.91),'Shared passage',BK,1)
 for a,b in [(9.3,-4.1),(18.7,30.1)]:p.arrow(c,P0(a,6.67),P0(b,6.67),DK,1,5)
 pt(*P0(14.5,15.97),'Design review     /     +16.20 ft',BK,1)
 for x,dir0 in [(-40,1),(38,-1)]:
  xx,yy=P0(x,11.65);line([(x,11.65),(x+dir0*2.6,11.65)],W,.7,[5,2,1,2])
  pt(xx,yy+16,'A',W,1);p.arrow(c,(xx,yy),(xx,yy-20),W,1.2,5)
 tag(c,(100,172),'F2     /     The lift would open to the side.',[(100,182),(465,182),(522,232),P0(-12.4,.56)],G)
 tag(c,(100,226),'The two existing stops face the stair.',[(100,236),(432,236),(470,271),P0(-15.7,4.045)],I)
 tag(c,(708,146),'Fabrication benches below',[(708,156),(755,156),P0(4.7,1.3)],I)
 tag(c,(947,373),'F1     /     The turn becomes an entrance.',[(947,383),(1234,383),P0(33.2,1.5)],G)
 line([(-7.2,17.15),(-7.2,18.45),(35.5,18.45),(35.5,17.15)],P,.55)
 pt(*P0(14.15,19.45),'42.7 ft overall',W,1)
def board1():
 begin(1,'STUDIO PLAN','FABRICATION & MANUFACTURING     /     DEVICE REVIEW     /     MIDDLE FLOOR     /     1/4 IN = 1 FT')
 s.diagram('plan',0,0,1584,792,plan)
 p.bar(s,18,36,702)
 p.caption(s,475,700,309,'TWO WORKTABLES','Designers and technicians compare a sample with its drawing before taking it upstairs for inspection.')
 p.caption(s,843,700,323,'TWO APPROACHES','At each stair, turn onto the passage or continue up the other flight. The proposed lift stop needs a side door.')
 p.caption(s,1221,700,325,'READING THE PLAN','Gold marks the trial floor and revised F1 run. Blue marks existing work. Dashed treads continue overhead.')
 done(1)
def board2():
 begin(2,'OCCUPIED SECTION','SECTION A     /     ACROSS BOTH TABLES     /     3/16 IN = 1 FT')
 s.image(t/'section.png',36,110,1134,567)
 P0=lambda x,y:(36+(43+x)*13.5,110+(40.5-y)*13.5)
 def drawing(c):
  # Cut solid material only where it meets the plane.
  def stripe(h,y,H,color):
   for q in sh.get_parts(h.intersection(LineString([(-40,11.65),(38,11.65)]))):
    if q.length>.002:
     x1= q.bounds[0];x2=q.bounds[2]
     c.rect(*P0(x1,y+H),(x2-x1)*13.5,H*13.5,color)
  stripe(room,F-1,1,G);stripe(floor,1.025,.19,W);stripe(ceil,24.985,.16,W)
  stripe(slab,30.122,.531,W);stripe(up,30.493,.19,I)
  for a,b in beams:stripe(beamshape(a,b),14.01,1.187,'#BD8437')
  for x in tableXs:stripe(box(x-3.75,tz-1.4,x+3.75,tz+1.4),F+2.39,.16,W)
  for y,vv,note in [(30.653,'+30.65 ft','Prototype inspection'),(24.985,'+24.99 ft','Existing workshop ceiling'),(16.197,'+16.20 ft','Design review'),(1.185,'+1.19 ft','Fabrication')]:
   py=P0(37,y)[1];color=G if y==F else I
   c.line([(1157,py),(1241,py)],color,.62);c.rect(1157,py-1.6,3.2,3.2,color)
   pt(1254,py-4,vv,color);pt(1254,py+13,note,W)
  for y0,y1,txt in [(1.215,14.01,'12.80 ft to the trial beam'),(F,24.985,'8.79 ft below the ceiling')]:
   ya=P0(0,y1)[1];yb=P0(0,y0)[1];c.line([(1444,ya),(1450,ya),(1450,yb),(1444,yb)],P,.52)
   pt(1435,(ya+yb)/2+4,txt,P,2)
 s.diagram('cut',0,0,1584,792,drawing)
 p.bar(s,13.5,36,702)
 p.caption(s,393,700,341,'GROUND FLOOR','Staff can keep making and testing parts below. Family consultation and dry sample transfer stay on this level, beyond the cut.')
 p.caption(s,783,700,340,'AT THE TURN','The inset edge follows the gaps between the benches. Both teams can see the workshop from their tables.')
 p.caption(s,1196,700,350,'ABOVE THE TABLES','The existing ceiling crosses the return flights. The gold floor, supports and F1 stair remain under review.')
 done(2)
def board3():
 begin(3,'AT THE LANDING','CUTAWAY     /     FROM THE WORKSHOP TOWARD THE GALLERY     /     NOT TO SCALE')
 s.image(t/'axon.png',158,101,1267.68,572.50)
 def aux(c):
  for x,text0,color in [(36,'Existing',I),(148,'Proposed',G)]:
   c.rect(x,133,25,7,color);pt(x+33,141,text0)
  tag(c,(56,296),'F2     /     Stair and lift',[(56,306),(267,306),(563,315)],I)
  tag(c,(1364,269),'F1     /     Shorter stair run',[(1364,279),(1285,279),(1077,338)],G)
  tag(c,(1350,548),'Sample work below',[(1350,558),(1260,558),(1058,527)],I)
 s.diagram('key',0,0,1584,792,aux)
 p.caption(s,36,700,421,'ONE SAMPLE, THREE STAGES','A technician brings a dry sample up from fabrication. The team marks the drawing together, then takes the prototype to inspection.')
 p.caption(s,557,700,423,'A SMALLER FLOOR','The two tables occupy the wider part of the floor. The short link on the right reaches F1 without covering another bench.')
 p.caption(s,1078,700,464,'WHAT THE CUTAWAY SHOWS','The exterior, ceiling and most of the upper floor are hidden. The gold outline on the lift shows where a new door would be needed.')
 done(3)
if __name__=='__main__':
 board1();board2();board3()
 if 'proof' not in sys.argv:
  b=f.open()
  for n in names:b.insert_pdf(f.open(p.EXP/(n+'.pdf')))
  b.save(out/'S015-Middle-Floor-Review.pdf',deflate=True,garbage=4)
