from pathlib import Path
import sys
import section_visibility as visibility
from reach import *
out=out6;tz=tz4;seats=chairs
import pymupdf as f
pdf=f.open()
ink='#132A38';sub='#405866';teal='#08688A';mint='#07816E';pale='#C8E3DE';light='#DDEAF0';sand='#F7E3C6';gold='#A56417';hot='#BF482D';slate='#9AAFB9';line='#B7C7D0'
rgb=lambda s:tuple(int(s[k:k+2],16)/255 for k in (1,3,5))
def txt(x,y,z,size=11,c=ink,bold=False):
    font='hebo' if bold else 'helv'
    assert 0<=y<=624 and x>=0 and x+f.get_text_length(z,fontname=font,fontsize=size)<=982,(x,y,z)
    pg.insert_text((x,y),z,fontname=font,fontsize=size,color=rgb(c))
def wire(pts,c=ink,w=.7,dash=None):
    pg.draw_polyline([tuple(q) for q in pts],color=rgb(c),width=w,dashes=dash)
def dot(p,r,c):
    pg.draw_circle(tuple(p),r,fill=rgb(c),color=None)
def arrow(q,r,c):
    q=np.array(q);r=np.array(r);v=r-q;v=v/np.linalg.norm(v);h=np.array([-v[1],v[0]])
    wire([q,r],c,1.55)
    pg.draw_polyline([tuple(r-6*v+3*h),tuple(r),tuple(r-6*v-3*h)],closePath=True,color=None,fill=rgb(c))
def paint(g,T,col=None,stroke=None,w=.55,dash=None,alpha=1):
    if g.is_empty:return
    if hasattr(g,'geoms'):
        for part in g.geoms:paint(part,T,col,stroke,w,dash,alpha)
    elif g.geom_type=='Polygon':
        sh=pg.new_shape()
        for ring in [g.exterior,*g.interiors]:sh.draw_polyline([tuple(T(pt))for pt in ring.coords])
        sh.finish(color=rgb(stroke)if stroke else None,fill=rgb(col)if col else None,width=w,closePath=True,even_odd=True,dashes=dash,fill_opacity=alpha)
        sh.commit()
    elif g.geom_type=='LineString' and stroke:wire([T(p) for p in g.coords],stroke,w,dash)
def para(x,y,w,z,size=11,c=sub):
    h=''
    for word in z.split()+['']:
        if not word or f.get_text_length(h+' '+word,fontsize=size)>w:
            txt(x,y,h,size,c);y+=size*1.36;h=''
        h=(h+' '+word).strip()
    return y
def note(x,y,w,label,body):
    txt(x,y,label,12,teal,True);end=para(x,y+20,w,body)
    assert end<=596,(label,end)
def page(label,title,summary):
    global pg
    pg=pdf.new_page(width=1000,height=624)
    txt(32,29,'THE INTERFACE     /     NORTHERN CLUSTER      +      S015 C.1      /      '+label,10,teal,True)
    txt(829,29,'DESIGN 7    /    REVISION 002',10,teal,True)
    txt(32,65,title,24,ink,True)
    txt(32,88,summary,11.6,sub)
    for y in (102,588):wire([(32,y),(968,y)],line)
    txt(32,606,'TECHNICAL RECORD     /     For review only. Source unchanged. All Centralized grades remain pending.',9.5,sub)
    txt(875,606,'S015 C.1  /     %02d'%len(pdf),10,teal,True)
def key(x,y,color,label):
    wire([(x,y-3),(x+18,y-3)],color,3)
    txt(x+24,y,label,10,sub)
def frame(x,y,w,h,lim):
 a,b,l,r=lim;z=min(w/(l-a),h/(r-b))
 return lambda q:(x+w/2+(q[0]-(l+a)/2)*z,y+h/2+(q[1]-(r+b)/2)*z)

lg='#F1F5F6';warm='#EDB95D';coral='#FADED5';dash='[3 2] 0'
def lab(x,y,v):txt(x,y,v,11,teal,True)
def trans(x,z,k):return lambda q:(x+q[0]*k,z+q[1]*k)
def bar6(x,y,k,n=10):
 wire([(x,y),(x+k*n,y)],ink,1)
 for h in (0,n/2,n):wire([(x+k*h,y-3),(x+k*h,y+3)],ink,1)
 txt(x-2,y+13,'0',9,sub);txt(x+n*k-7,y+13,'%d ft'%n,9,sub)
def path6(q,tr,c=teal):
 paint(q.buffer(1.5,cap_style=2),tr,c,alpha=.12)
 wire([tr(p) for p in q.coords],c,1.7)
 arrow(tr(q.interpolate(q.length-1.1).coords[0]),tr(q.coords[-1]),c)
def stairplan(st,tr,level):
 for i in ([0,1] if not level else [2,3]):
  a,z,d=st.rows[i];end=a+d*(st.count[i]-1)*pitch
  for m,(q,y) in enumerate(st.t[i]):
   overhead=not level and (i>0 or m>6)
   paint(q,tr,lg if overhead else sand,gold,.48,dash if overhead else None)
  if not level and i==0:
   for off in [-.12,.12]:wire([tr((a+6.1+off,z-2)),tr((a+7+off,z+2))],ink,1.15)
  paint(st.p[i+1],tr,warm,gold,.5)
  arrow(tr((a+.2*d,z)),tr((end-.28*d,z)),ink)
def liftplan(tr):
 paint(liftwall,tr,teal,teal)
 paint(car,tr,light,teal)
 paint(door6,tr,sand,gold)
 paint(lobby,tr,None,mint,.7,dash)
def mask6(y,keys):return union([q for k,q in data(y).items() if k in keys])
obs6=pickle.loads((t6/'obstacle.pkl').read_bytes())
walks=pickle.loads((t6/'walks.pkl').read_bytes())
def cutbox(p,T0):paint(p,T0,light,slate)
page('01   /   DESIGN CHOICE','Return the last flight into the existing floor opening','The folded stair keeps fabrication, consultation and inspection in sequence. Only the crossover variant connects both galleries to both stairs.')
for i,(title,desc) in enumerate([('C    /    Long return','Both top landings hit the envelope'),('C.1a    /    Equal upper flights','F2 still reaches the wall'),('C.1b    /    Early turn','Both top landings clear the walls')]):
 xx=32+319*i
 lab(xx,131,title);txt(xx,150,desc,10.8,ink)
 for j in [0,1]:
  x0=-1 if not j else -41.7;z0=-12 if not j else 1.03
  tr=trans(xx-7.15*x0,169+112*j-7.15*z0,7.15)
  clip6=box(x0,z0,x0+40,z0+13.6)
  paint(clip6,tr,lg);paint(clip6.intersection(under),tr,light)
  wall=mask6(30,[0,1]).intersection(clip6)
  paint(wall,tr,sub,sub,.66)
  if i==0:
   q=pads4(j)[4]
   for n,h,y in steps(j):
    if n>27:paint(h,tr,sand,gold,.4)
   paint(pads4(j)[3],tr,warm,gold);paint(q,tr,warm,gold)
   arrow(tr(lane(j)[2]),tr(lane(j)[3]),ink)
  else:
   st=Return(j,13)if i==1 else stairs[j]
   q=st.p[4];stairplan(st,tr,1)
  paint(wall.intersection(q),tr,hot,hot,1)
  txt(xx+37,183+j*112,'F%d'%(j+1),9,teal,True)
 if i!=2:wire([(xx+302,120),(xx+302,503)],line)
for i,body in enumerate(['The earlier local trims relieve the ceiling, but the long upper runs still arrive against the wall. F2 also clips the front of the lift. Keep this version as the graphic reference.','Two flights of 13 rises give a regular rhythm and leave the F1 inspection station in place. The F2 arrival still overlaps about 1.14 sq ft of wall projection. Reject the pair.','Use 17 rises up to the turn and nine back. The landings finish 7.44 ft earlier than in C.1a. Move the inspection station, fit the side lift and test the crossover separately.']):
 para(32+i*319,408,284,body,11.4)
key(32,515,sub,'Existing wall');key(150,515,warm,'Proposed stair');key(272,515,hot,'Landing overlap');txt(440,515,'Comparison plans at the same magnification. Arrows point uphill.',10,sub)
wire([(32,534),(968,534)],line)
txt(32,555,'RECOMMENDATION',11,teal,True);txt(158,555,'Review C.1b with the wall retained first. A separate scene tests one opening through the original gallery return.',11,ink)
txt(32,574,'Use the conditional scene only to weigh the second escape direction and lift access against the cost of altering the original wall.',10.4,sub)

page('02   /   GROUND','Keep both stair feet clear of fabrication','Ground floor at +1.19 ft    /    1:144 at full size (1 in = 12 ft)    /    S1 and S2 are separate door approaches. Neither trace establishes public discharge.')
tr=trans(446,322,6);window=box(-62,-33,43,29)
paint(floor.intersection(window),tr,lg,slate)
paint(mask6(1,[0,1,5,6,7]).intersection(window),tr,sub,ink)
for k,bt in bays.items():
 for nm in ['front','rear','work','rack']:
  h=bt[nm].intersection(window).intersection(floor)
  paint(h,tr,light if nm in ['front','rear']else '#7C9AA8',slate,.45)
paint(deck,tr,None,gold,.8,dash)
for q in cols6:paint(q,tr,ink,ink)
for st in stairs:
 stairplan(st,tr,0)
 for zz in (st.p[1].bounds[1]+.28,st.p[1].bounds[3]-.28):paint(sq(st.p[1].centroid.x,zz,.46,.46),tr,ink,ink)
liftplan(tr)
path6(walkLift,tr,mint)
for j,q in enumerate(gnd):
 path6(q,tr,(teal,gold)[j])
 x,y=tr(q.coords[-1]);dot((x,y),3,ink);txt(x-21,y-8,'S%d'%(j+1),11,ink,True)
for x,y,h in [(2.1,-13.1,'F1  UP'),(-39,2.4,'F2  UP'),(29,-17,'Bay 5'),(-18,-4,'Lift')]:txt(*tr((x,y)),h,9,ink,True)
bar6(37,500,6,20)
key(32,557,teal,'F1 to S1');key(135,557,gold,'F2 to S2');key(239,557,mint,'Lift to S1');key(352,557,slate,'Equipment');key(470,557,ink,'Walls and posts')
txt(32,574,'Pale bands mark working and maintenance areas. Fine gold dashes mark the studio overhead. Stairs break above the cut.',9.8,sub)
note(728,135,237,'Separate approaches','F1 turns toward S1 over 35.49 ft. F2 runs 22.13 ft to S2. Their swept paths do not cross. The lift opens toward S1, sharing that door approach for ordinary access.')
note(728,263,237,'A small change in level','The S2 strip reaches +1.232 ft against +1.215 ft workshop finish. Check both edges on site and detail a flush transition. No fixed overhead block was found on the ground traces.')
note(728,394,237,'Doors are an intermediate goal','Both doors lead to 22 ft aprons. Previous checks found breaks roughly 2 and 3 ft beyond. Keep discharge, site grading, street access and door hardware open for review.')

page('03   /   DESIGN REVIEW','Turn the tables across the room','Middle floor at +16.20 ft    /    1/8 in = 1 ft    /    The full 42.7 ft studio frontage stays in place. Pulling out a chair no longer closes the passage.')
tr=trans(400,235,9)
paint(deck,tr,'#FFF3DB',gold)
for st in stairs:
 for m,(q,h) in enumerate(st.t[1]):paint(q,tr,sand,gold)
 for m,(q,h) in enumerate(st.t[2]):paint(q,tr,sand if m<7 else None,gold,.55,None if m<7 else dash)
 for i in [1,2]:
  a,z,d=st.rows[i];arrow(tr((a,z)),tr((a+d*pitch*(st.count[i]-1),z)),ink)
liftplan(tr)
for v0 in guards6:wire([tr(q)for q in v0],gold,1.3)
for q in desks:paint(q,tr,light,ink)
for a,h in zip(occupied,pulled):paint(h,tr,coral,hot,.6,dash);paint(a,tr,teal,teal)
for q,c in zip([mlift,*mid],[mint,teal,gold]):path6(q,tr,c)
for x,z,h in [(23,-11.4,'F1   /   UP'),(-25.4,2.8,'F2   /   UP'),(-12,-3.5,'Side entry'),(2,3.6,'Clear passage'),(13,18.8,'5.68 ft clear')]:txt(*tr((x,z)),h,10,ink,True)
bar6(34,162,9,20)
key(32,212,mint,'Step-free approach');key(32,235,teal,'Direction to F1');key(32,258,gold,'Direction to F2')
key(32,334,teal,'Seated');key(32,356,hot,'18 in pullback')
txt(32,392,'Gold dashes show overhead treads.',9.5,sub)
txt(32,408,'Dark arrows indicate ascent.',9.5,sub)
wire([(749,125),(749,412)],line)
note(768,142,193,'Option C','The previous front gap fell from 38.7 in to 20.7 in with an 18 in pullback. The rear gap fell to 4.2 in. One occupied row could block the only passage.')
note(768,295,193,'C.1b','Two 6.4 by 2.8 ft tables keep eight seats. All eight chairs can move 18 in away from the tables. The two inner rows leave 5.68 ft between them.')
wire([(32,426),(968,426)],line)
note(32,452,288,'From the lift','A 5 ft square landing opens into the passage. The middle route to the shared aisle point is 35.03 ft. Keep a loose chair removable for a wheelchair position.')
note(348,452,286,'Clear edges','From the front rail face to the nearest table edge is about 3.72 ft. The two paths split before the tables. The short space behind each end is outside the through route.')
note(662,452,296,'Area and use','The gross studio, links and two turns occupy 632.98 sq ft against 638.38 previously. Confirm furniture selection, knee clearance, program allocation and privacy before adoption.')

page('04   /   INSPECTION','One wall controls the second way out','Upper gallery at +30.65 ft    /    1:144 at full size (1 in = 12 ft)    /    The highlighted opening is a separate trial requiring approval.')
tr=trans(292,321,6)
paint(upper6,tr,lg,slate)
paint(obs6.intersection(upper6).simplify(.042),tr,'#728997',sub,.3)
for st in stairs:
 for i in (2,3):
  for q,h in st.t[i]:paint(q.intersection(st.hole),tr,sand,gold,.48)
  x,z,d=st.rows[i]
  xa=st.hole.bounds[2]-.2 if i==2 else x+.12
  arrow(tr((xa,z)),tr((x+(st.count[i]-1)*pitch*d-.2*d,z)),ink)
 paint(st.p[3],tr,warm,gold,.4)
 paint(st.p[4],tr,warm,gold,.4)
 paint(st.hole,tr,None,ink,.58)
liftplan(tr)
for j,qq in walks.items():
 for h in qq:wire([tr(p0)for p0 in h.coords],slate,.45)
 x,y=tr(X(u['upper'][j]['origin']))
 dot((x,y),2.3,teal);txt(x+4,y-2,str(j+1),8.8,ink,True)
for h,c in [(link,mint),(baseA,teal),(baseB,gold),(ulift,mint)]:path6(h,tr,c)
paint(gate,tr,None,hot,1.45)
x,y=tr((3.6,9.45));wire([(x,y),(x,457),(389,457)],hot,.85);txt(395,461,'Conditional passage',10.8,hot,True)
bar6(36,168,6,20)
key(36,201,slate,'Sample traces')
key(36,221,mint,'Level connection')
for x,z,h in [(-37,16.5,'F2    /    return'),(18,5.9,'F1    /    return'),(-18.8,-5,'Lift')]:txt(*tr((x,z)),h,10,ink,True)
lab(766,127,'Approximate feet to doors')
for col,x in [('Point',768),('F1 / S1',827),('F2 / S2',906)]:txt(x,149,col,10,sub,True)
for j,qq in walks.items():
 y=170+18*j
 txt(769,y,str(j+1),10,ink,True)
 for k,p in enumerate(qq):
  through=p.intersects(gate)
  txt(827+k*79,y,('%.1f'%(p.length+climb(stairs[k],True)+gnd[k].length))+(' *'if through else ''),10.5,hot if through else ink)
txt(769,325,'* Uses the opening',10,hot,True)
note(768,360,198,'Intact wall','Points 1-6 have F1. Points 7-8 have F2 and the lift. The retained return blocks transfer. There is no second direction between the two galleries.')
wire([(32,478),(968,478)],line)
para(32,498,444,'The trial removes a 3.49 ft strip along local Z from the original return above the floor to +38.44 ft. A level strip connects through the existing gap opposite. The 59.70 ft link is clear in the test. Protect both sides and resolve the wall head, fire separation and any exterior exposure before consent.',10.7)
para(514,498,450,'Shift one inspection station and its rack +10.2 ft in X and +8.1 ft in Z. Move one side desk -17 ft in X and +0.56 ft in Z. This frees F1 and the F2 lift approach. The table adds the stair and ground travel to each tested trace. It excludes street travel. Shared approaches still need review.',10.7)

def extendedsection(x,y,st):
 tr=lambda q:(x+q[0]*9,y-q[1]*9)
 d=0;shapes=[];begin=[];ends=[]
 for i,n in enumerate(st.count):
  top=st.h[i+1];start=st.h[i];dy=rises[i//2];run=(n-1)*pitch
  begin.append(d);ends.append(d+run)
  for k in range(n-1):
   z=start+dy*(k+1)
   paint(box(d+k*pitch,z-.37,d+(k+1)*pitch,z),tr,warm,gold,.38)
  for ofs,col,ds in [(-.75,gold,None),(3,sub,None),(H,mint,dash)]:
   wire([tr((d,start+dy+ofs)),tr((d+run,top+ofs))],col,1.15 if ofs<0 else .72,ds)
  for k in range(0,n,3):
   u0=d+k*pitch;h=start+(k+1)*dy
   wire([tr((u0,h)),tr((u0,h+3))],sub,.48)
  d+=run
  length=[3.8,3.8,3.8,4.1][i]
  paint(box(d,top-(1 if i==1 else .37),d+length,top),tr,gold,ink,.42)
  wire([tr((d,top+H)),tr((d+length,top+H))],mint,.65,dash)
  if i in (1,2):
   head=tr((d+length*.54,top+5.42));dot(head,2.95,sub)
   wire([tr((d+2,top+.05)),tr((d+1.6,top+2.47)),tr((d+1.96,top+4.99))],sub,2.55)
   wire([tr((d+1.98,top+4.44)),tr((d+2.7,top+3.14)),tr((d+3.5,top+3.46))],sub,1.18)
   wire([tr((d+1.6,top+2.47)),tr((d+.7,top+.09))],sub,1.8)
  txt(*tr((begin[i]+.1,start-2.15)),str(n)+' rises',8.7,ink,True)
  d+=length
 paint(box(0,24.985,begin[2]+1.91,25.145),tr,slate,sub,.45)
 paint(box(0,30.122,begin[2]+7.44,30.683),tr,sub,sub)
 paint(box(ends[3],30.122,d,30.683),tr,sub,sub)
 txt(*tr((0,26.05)),'Ceiling +24.99',9,sub)
 txt(*tr((0,31.9)),'Inspection +30.65',9,ink,True)
 txt(*tr((begin[1]-.8,18.4)),'Studio +16.20',9,teal,True)
 txt(*tr((0,10)),'+8.98',9,sub)
 x1,y1=tr((begin[2]+1.91,24.985));wire([(x1,y1),(x1,y1+7.087*9)],hot,1.15)
 txt(x1+4,y1+13,'85.0 in',9.5,hot,True)
 txt(*tr((begin[3]-9.3,34.6)),'Rest +25.67',9,sub)
page('05   /   STAIR SECTIONS','Lift the upper turn above the ceiling','Developed sections at 1/8 in = 1 ft. Each flight unfolds in the uphill direction. Turns are shown by their landing depths. See Board 02 for the occupied cross section.')
# Use a single developed stair section with measured parallel cuts at the right.
extendedsection(42,465,s1)
lab(39,131,'F1 AND F2     /     MATCHED RISES')
key(40,163,mint,'80 in above nosings');key(201,163,gold,'Proposed work')
bar6(38,504,9,10)
for j,st in enumerate(stairs):
 y0=141+172*j
 lab(613,y0,'F%d    /    Ceiling and upper openings'%(j+1))
 k=9;off=623-k*(st.rows[0][0]-4.0)
 m=trans(off,y0+32-k*(st.rows[1][1]-1.9),k)
 bb=st.band.envelope.buffer(.4)
 paint(bb,m,lg)
 paint(bb.intersection(under),m,light,slate,.35)
 paint(st.cut.intersection(ceil),m,sand,gold,.65)
 paint(st.hole,m,None,teal,1.25)
 paint(st.p[4],m,warm,gold)
 txt(615,y0+131,'%.2f sq ft ceiling relief    /    %.2f sq ft finish removed'%(st.cut.intersection(ceil).area,st.hole.intersection(up).area),10.5,ink)
key(615,462,gold,'Soffit trim');key(721,462,teal,'Clear opening');key(846,462,slate,'Retained slab')
wire([(32,481),(968,481)],line)
para(165,502,369,'Use 11.16 in goings. Rise is 6.66 in below and 6.69 in above the studio. The tallest run rises 9.47 ft. Across both stairs, the tightest pitch clearance occurs on flight 3, 1.91 ft from the turn. Ground and gallery finishes sit 0.03 ft above their structural datums.',10.6)
para(557,502,409,'Clear openings fit within the existing slab slots without cutting their edges. The full study includes 324.69 sq ft of infill beneath the revised finish. Frame this work, coordinate edge ties and restore ceiling services. The 45.6 in stair width leaves about 41.2 in between the modeled handrails.',10.6)

page('06   /   CUT THROUGH EACH RETURN','Look directly through the ceiling relief','Two occupied sections at 1/8 in = 1 ft. Each cut passes through the rising third flight. The fourth flight is visible beyond it.')
for j,st in enumerate(stairs):
 x0=52+j*482;y0=148;ctr=[18,-21][j];zz=st.rows[2][1];lo=ctr-22;hi=ctr+22
 lab(x0,131,['F1    /    Above the fabrication bench','F2    /    Alongside the lift'][j])
 visibility.check_asset(t6/f'F{j+1}.png',f'F{j+1}')
 pg.insert_image(f.Rect(x0,y0,x0+414,y0+369),filename=str(t6/f'F{j+1}.png'))
 def at(xx,yy):return (x0+9*(xx-ctr+23),y0+9*(41-yy))
 def band(geom,l,h,c):
  for p0 in sh.get_parts(geom.intersection(LineString([(lo,zz),(hi,zz)]))):
   if p0.length>.002:pg.draw_rect(f.Rect(at(p0.bounds[0],h),at(p0.bounds[2],l)),fill=rgb(c),color=None)
 band(floor,1.025,G6,'#E6ECED');band(ceiling6,24.985,25.145,'#F4FAFD')
 band(upper6,30.493,30.683,'#F4FAFD');band(patch,30.122,30.493,'#A8BECA')
 band(slab,30.122,30.653,'#DBEDF2')
 band(deck,F-1,F,warm)
 band(st.p[3],st.h[3]-.36,st.h[3],warm)
 for s0,h in st.t[2]:band(s0,h-.32,h,warm)
 xx=st.rows[2][0]-1.91
 wire([at(xx,17.898),at(xx,24.985)],'#7FE0CF',1.5)
 for h in [17.898,24.985]:wire([at(xx-.36,h),at(xx+.36,h)],'#7FE0CF',1.45)
 txt(x0,536,'Local Z %+.2f ft   /   Clear height at the marked edge 85.0 in'%zz,10.8,teal,True)
txt(52,561,'White marks the ceiling in the cut plane. Gold marks the stair and studio. The ceiling line in front of F1 on Board 02 is 15.44 ft nearer the viewer.',10.3,ink)
page('07   /   VERTICAL ACCESS','Give the lift its own threshold','Existing shaft and proposed three-stop lift    /    Enlarged plan at 1/4 in = 1 ft    /    Section at 1/8 in = 1 ft')
tr=trans(403,229,18)
paint(deck.intersection(box(-20,-4,-4,9)),tr,sand)
paint(data(30)[119],tr,sub,ink)
for q,y in s2.t[1]:paint(q,tr,sand,gold,.55)
paint(s2.p[2],tr,sand,gold)
paint(s2.r[2].intersection(box(-19,7,-6,9)),tr,lg,gold)
liftplan(tr)
oldLift=sh.MultiPoint(T[K==130].reshape(-1,3)[:,::2]).convex_hull
paint(oldLift,tr,None,hot,1,dash)
paint(oldLift.intersection(s2.r[1]),tr,hot,hot)
txt(103,241,'60 x 60 in',10,teal,True);txt(200,240,'5 ft lobby',10,ink,True)
arrow((181,251),(220,251),teal)
txt(36,131,'Daylight fin retained',10,ink,True);wire([(135,137),(139,181)],sub)
txt(198,131,'New side opening',10,teal,True);wire([(229,140),(196,216)],teal)
txt(94,341,'F2    /    UP',10,ink,True);arrow((157,338),(242,338),ink)
bar6(46,416,18,5)
key(43,461,hot,'Earlier shaft');key(153,461,teal,'New return')
# vertical cut through the side entrance
tr=lambda q:(622+q[0]*9,479-q[1]*9)
for i,h in enumerate([G6,F,U6]):
 final=[F,U6,40.9][i]
 paint(box(-18.72,h,-18.49,final),tr,teal)
 paint(box(-12.75,h+7.25,-12.52,final),tr,teal)
 paint(box(-12.52,h-.57,-3.15,h),tr,sub,ink)
 if i!=1:paint(box(-12.72,h,-12.59,h+7.25),tr,slate,slate)
 txt(*tr((-11.7,h+.99)),['Fabrication','Review','Inspection'][i],10,ink,True)
 txt(*tr((-26.9,h+.12)),['+1.19','+16.20','+30.65'][i],10,teal,True)
 wire([tr((-22,h)),tr((-18.72,h))],line)
paint(box(-18.06,F,-13.06,F+7.5),tr,light,teal,.9)
wire([tr((-15.6,F+7.5)),tr((-15.6,40.9))],slate,.7,dash)
arrow(tr((-15.4,F+2.8)),tr((-9.1,F+2.8)),teal)
for h in (F,U6):
 xx,yy=tr((-4.65,h))
 dot((xx,yy-48),3.2,sub);wire([(xx,yy-44),(xx,yy-21),(xx+2,yy)],sub,2.6)
 wire([(xx,yy-22),(xx-6,yy)],sub,1.5)
 wire([(xx,yy-39),(xx-6,yy-29),(xx-11,yy-31)],sub,1.3)
bar6(444,496,9)
note(645,136,316,'Move the door off the flight','The former shaft return intruded about 4.6 in into F2. The proposed 6.2 by 5.6 ft outside lining leaves 1.92 in to the flight. The upper daylight fin is just outside the new wall. Survey that small tolerance before fixing the enclosure.')
note(645,279,315,'Three level entries','Face the lobby at all three stops. The model places a car at the middle floor with its entrance open. The 42 in wide opening is 7.25 ft high. Ground and gallery doors are closed. No floor plate or daylight fin intersects the working shaft volume.')
note(645,413,315,'Hold for lift supplier','Car, guides and jambs are schematic. Confirm clearances, rated construction, pit, overhead, controls, power, rescue and door operation. A larger shaft would reopen the F2 study.')
wire([(32,520),(968,520)],line)
para(32,542,919,'Ordinary step-free route under study. From S1, follow the 34.34 ft route to the lift. Change level for design review or the near gallery. The other gallery needs the crossover. Keep a clear turning space and coordinate accessible discharge separately. The lift is excluded from the two stair routes.',11.2)

page('08   /   BEARING AND ACCESS','Shorten the projection without losing Bay 5','Under the studio at 1/8 in = 1 ft. The beams and posts describe possible load paths. Member sizes, foundations and connections require engineering.')
tr=trans(251,293,9);window=box(-24,-17,39,21)
paint(window.intersection(floor),tr,lg)
for k,bt in bays.items():
 for nm in ['front','rear','rack','work']:
  paint(bt[nm].intersection(window),tr,light if nm in ['front','rear']else '#768C9C',slate,.5)
paint(deck,tr,None,gold,1,dash)
for q,b0 in bars6:paint(beamshape(q,b0),tr,warm,gold,.38)
paint(s1.p[2].intersection(work),tr,hot,hot,.4,None,.65)
for q in cols6:paint(q,tr,ink,ink)
for st in stairs:
 paint(st.p[1],tr,None,teal,.87)
 for zz in (st.p[1].bounds[1]+.28,st.p[1].bounds[3]-.28):paint(sq(st.p[1].centroid.x,zz,.46,.46),tr,ink,ink)
wire([tr(p) for p in beams[9]],hot,1,dash)
dot(tr(rod.centroid.coords[0]),3,hot);dot(tr(h242.centroid.coords[0]),3,teal)
txt(379,133,'Bay 5    /    existing fabrication',10,ink,True)
wire([(498,139),tr((31,-10.2))],ink,.6)
txt(38,228,'F2 lift',10,teal,True);wire([(75,225),tr((-15,-1.4))],teal)
paint(liftwall,tr,teal)
bar6(37,493,9,20)
key(36,531,ink,'Post');key(117,531,gold,'Proposed framing');key(260,531,hot,'Over worktop');key(388,531,slate,'Equipment')
txt(35,557,'Dashed red line shows the former cantilever. The two dots show the lighting hanger before and after.',10,sub)
txt(35,573,'Blue outlines identify the first rests. The upper rests use ties to the proposed opening framing.',10,sub)
note(625,137,331,'F1    /    A shorter span','Replace the single 15 ft projection with paired beams. Bear the crosspiece on a post at the edge of the maintenance band and tie it to the backspan. The tip extends about 6.6 ft beyond this crosspiece. Check torsion and deflection before choosing steel.')
note(625,275,330,'Leave the equipment in place','The F1 turn still projects over 11.18 sq ft of worktop and the second run over 1.61 sq ft. The beams clear finish by 12.80 ft. A conservative 0.95 ft allowance below the first overlapping tread leaves 10.14 ft above the working band. Offset hanger 242 by 1.25 ft.')
note(625,432,330,'F2 and the first rests','Retain the skew transfer on the lift side. Test eleven deck posts and two supports at each lower rest. The nearest post is 2.88 in outside a service band. Verify anchors, equipment replacement and real maintenance envelopes before approval.')

page('09   /   DECISIONS','What the routes establish','The independent stair branches are spatial studies. The two nearby doors do not meet the project separation test.')
note(32,136,437,'01    /    Two branches from the studio','At the shared aisle point, one route turns to F1 and S1 and the other turns to F2 and S2. The paths measure about 102.6 and 81.7 ft including stairs. They separate at the aisle point and reach different doors. Each table still has an initial approach to the aisle.')
note(32,251,437,'02    /    The return wall is a decision','With the wall intact, each gallery has only one stair. With the opening, all eight samples reach both stairs. The swept traces test fixed obstacles at a 36 in width and 80 in height, plus floor support. A figure near point 2 occupies part of that clearance. Manage queuing separately.')
note(32,367,437,'03    /    Remote discharge remains open','S1 and S2 are 38.13 ft apart against the assignment target of 149 ft. The S1 to S4 span is 293.49 ft but the earlier remote traces stop short. Reserve a protected remote connection for a separate core decision. No third exit or continuous public-way connection is established.')
note(32,488,437,'04    /    Capacity and protection','Retain the campus evening scenario of about 800 and the three-exit investigation. Verify loads by story, common travel, smoke separation, rated enclosures, accessible egress and the site boundary. No compliance finding.')
wire([(496,123),(496,564)],line)
note(519,136,440,'Check the location without transforming it','The street is along the top of the board locator and Biscayne Bay below. Smaller site Z plots right, toward larger Rhino Y. The new studio spans site Z -2464.87 to -2419.24 ft. The earlier parcel comparison supports the right-hand end as geographic north. B1 labels model north the other way.')
note(519,264,440,'Keep original identifiers','Use Northern Cluster and S015 for review. Revision 002 and the source data still use Southern Corner. Keep 9071c4ff and 5012c4a1 registered as saved. The local origin in site feet is (1140.703, 0, -2435.312). The GLB includes the inverse placement axes. True north remains unconfirmed.')
note(519,395,440,'Consent requested','Review the stair folds, two localized ceiling cuts, slot infill, lift, revised tables and support positions. Treat the return opening as a separate decision. Preserve N072 B2.2, N4, the 60/40/20 ft limits, core and displacement studies, facade, landscape and vehicle access. No grades or approvals change.')
txt(519,528,'Review sequence    /    GLB scene 01, then 02, then 03',10.8,teal,True)
para(519,547,438,'01 isolates the cutaway. 02 retains the original return in the complete model. 03 shows the conditional passage. Both complete scenes use the proposed interior.',10)

page('10   /   VERIFICATION','Model and drawing checks','S015 Northern Cluster   /   Option C.1b   /   Local review only   /   16 December 2026')
note(32,136,433,'Source and scope','Start with the 547,213 triangles of S015-Southern-Corner.glb. Retain its registered coordinates. Substitute the two later stair assemblies, lift parts, local overheads and floor finishes only in the study. Exclude display figures from fixed-route tests. The whole-campus review and external roads remain separate.')
note(32,274,433,'How the checks work','Clip source and proposed triangles between each sloping pitch plane and a plane 80 in higher. Repeat at flat landings. Check handrails separately as edge projections. Intersect the two upper voids with the existing slab and underside. Both overlap areas are zero. The top rests each have 11.22 ft clear to the next ceiling.')
note(32,415,433,'Travel estimates','Use a 3 in grid, simplify visible segments and test a 1.5 ft buffer continuously against projected fixed obstructions and proposed finish. Add the inclined flight lengths and nominal landing turns. The eight upper samples give 102.9-187.8 ft to doors. Shortest paths, crowd movement and maximum common travel are not established.')
note(514,136,444,'Graphic registration','The 22 by 11 in sheets use a 1/4 in plan and a 3/16 in section per foot. Their 20 ft bars measure 360 and 270 pt. Section A cuts local Z +11.34 ft and looks toward decreasing Z. The workshop and gallery labels follow source datums. The studio is +16.197 ft. The cutaway omits overlying construction for visibility.')
note(514,275,444,'Presentation proof','The plan is vector. Section and cutaway renderings place at 309 and 408 ppi. Print PNGs are 6600 by 3300. WebPs are 3300 by 1650. All six editable layouts reopened with their own links, fonts and unfilled text frames. No overset text. Print at actual size. Technical diagrams are scaled only where stated.')
lab(514,414,'Reference checks   /   Select a source to open it')
def cite(x,y,desc,url):
 txt(x,y,desc,10,teal,True)
 pg.insert_link({'kind':f.LINK_URI,'from':f.Rect(x,y-11,x+f.get_text_length(desc,fontname='hebo',fontsize=10),y+2),'uri':url})
cite(514,435,'Elevator car dimensions    /    U.S. Access Board, section 407.4.1','https://www.access-board.gov/guidelines-and-standards/buildings-and-sites/about-the-ada-standards/guide-to-the-ada-standards/chapter-4-elevators-and-platform-lifts/')
cite(514,455,'Stair comparison    /    IBC 2024, Chapter 10, section 1011','https://codes-conv.iccsafe.org/content/IBC2024V2.0/chapter-10-means-of-egress')
cite(514,475,'Jurisdiction and governing edition    /    Florida Building Commission','https://www.floridabuilding.org/c/default.aspx')
cite(514,495,'Orientation    /    Miami-Dade parcel layer, folio 01-3231-075-0010','https://gisfs.miamidade.gov/mdarcgis/rest/services/MD_PA_PropertySearch/MapServer/1')
para(514,517,443,'Use the checks as design targets. Confirm the applicable edition and local amendments. See Revision 002, Assignment 4, B1 sheet 02 and the earlier S015 Northern Cluster proof and handoff.',10)
txt(32,566,'Input SHA-256    '+sha(g.model),9.7,ink)
pdf.save(out6/'S015-C1-Technical.pdf',deflate=True,garbage=4)
for j,pg in enumerate(pdf):pg.get_pixmap(matrix=f.Matrix(.78,.78)).save(t6/f'v{j}.png')
