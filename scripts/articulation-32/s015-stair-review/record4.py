from check4 import *
out=dst;tz=tz4;seats=chairs
import pymupdf as f
pdf=f.open()
ink='#132A38';sub='#405866';teal='#08688A';mint='#07816E';pale='#C8E3DE';light='#DDEAF0';sand='#F7E3C6';gold='#A56417';hot='#BF482D';slate='#9AAFB9';line='#B7C7D0'
rgb=lambda s:tuple(int(s[k:k+2],16)/255 for k in (1,3,5))
def txt(x,y,z,size=11,c=ink,bold=False):
    font='hebo' if bold else 'helv'
    assert x+f.get_text_length(z,fontname=font,fontsize=size)<=982,(x,y,z)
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
    txt(32,29,'THE INTERFACE     /     SOUTHERN CORNER      +      S015.1      /      '+label,10,teal,True)
    txt(829,29,'DESIGN 7    /    REVISION 002',10,teal,True)
    txt(32,65,title,24,ink,True)
    txt(32,88,summary,11.6,sub)
    for y in (102,588):wire([(32,y),(968,y)],line)
    txt(32,606,'TECHNICAL RECORD     /     For review only. Source unchanged. All Centralized grades remain pending.',9.5,sub)
    txt(875,606,'S015.1     /     %02d'%len(pdf),10,teal,True)
def key(x,y,color,label):
    wire([(x,y-3),(x+18,y-3)],color,3)
    txt(x+24,y,label,10,sub)
def frame(x,y,w,h,lim):
 a,b,l,r=lim;z=min(w/(l-a),h/(r-b))
 return lambda q:(x+w/2+(q[0]-(l+a)/2)*z,y+h/2+(q[1]-(r+b)/2)*z)
def label(x,y,s):txt(x,y,s,11,teal,True)
def mark(q,p,text,dx,dy,col=ink):
 x,y=q(p);dot((x,y),2.3,col);wire([(x,y),(x+dx,y+dy)],col);txt(x+dx+3 if dx>0 else x+dx-4-f.get_text_length(text,fontname='hebo',fontsize=10),y+dy+3,text,10,col,True)
def row(x,y,fields,widths,color=ink,header=False):
 for z0,w in zip(fields,widths):
  assert f.get_text_length(z0,fontname='hebo' if header else 'helv',fontsize=10.2)<w,(z0,w)
  txt(x,y,z0,10.2,color,header);x+=w
dr=pickle.loads((t4/'dat.pkl').read_bytes())
trims=pickle.loads((t4/'trims.pkl').read_bytes())
def grid(x,y,wide,rows,pitch=20):
 for i0,r0 in enumerate(rows):
  row(x,y+pitch*i0,r0,wide,teal if not i0 else ink,not i0)
  wire([(x,y+pitch*i0+6),(x+sum(wide),y+pitch*i0+6)],line,.5)
def overview(j,q):
 for k,h in bays.items():
  for nm in ('work','rack'):paint(h[nm].intersection(box(-41,-12,38,18)),q,light,slate,.45)
 paint(union([*land,deck]) if j==0 else newdeck,q,sand,gold)
 for k in [0,1]:
  if not j:
   for nm,h in alt[k].items():
    if nm.startswith(('switchback tread','upper arrival','turning tread')):paint(hull(h),q,'#CCE0EA',teal,.44)
  else:
   for num,h,y in steps(k):paint(h,q,'#E6F1F4',teal,.42)
   for h in pads4(k):paint(h,q,pale,mint,.75)
   for row0,n in zip(scheme(k)[0],Fq):
    xx,z,di=row0;r=versions['C'][k][1]
    arrow(q(coords(k,xx,z)),q(coords(k,xx+di*(n-1)*r,z)),teal)
 for x in tableXs:paint(box(x-3.75,tz-1.4,x+3.75,tz+1.4),q,None,gold)
 for x,z,di in seats:paint(box(x-.74,z-.74,x+.74,z+.74),q,teal)
 paint(sh.MultiPoint(T[K==130].reshape(-1,3)[:,::2]).convex_hull,q,slate,ink)
 if j:
  paint(newdeck.intersection(work),q,hot)
  for a0 in [0,1]:paint(pads4(a0)[4].intersection(proj(T[(K==1)&hit(*pads4(a0)[4].bounds,30.71,37.32)],30.71,37.32)),q,hot,hot)
page('01    /    COMPARISON','Keep the inset studio for study. Neither stair is ready to adopt.','The four-flight layout reduces the climbing height between rests. It cannot yet connect fabrication to inspection without interference.')
for j in (0,1):
 x=32+482*j
 label(x,125,['EARLIER INSET    /    Two climbs per stair','C    /    Four climbs per stair'][j])
 q=frame(x,131,448,176,(-42,-12,38,18));overview(j,q)
 txt(x+185,143,'F1',10,ink,True);txt(x+75,282,'F2',10,ink,True)
key(32,321,teal,'Flight');key(138,321,mint,'Trial landing');key(275,321,gold,'Review floor');key(417,321,slate,'Lift and work below');key(610,321,hot,'Bay 5 beneath turn or upper wall at landing')
grid(32,351,[171,160,187,410],[
 ['Study','F1 / F2 going','Foot shift back, ft','Impact at the turn and arrival'],
 ['Source and earlier inset','11.40 then 10.944 / 11.40 in','0 / 0','Original 2.40 ft landing pieces. Inset shortens F1 by 4 percent.'],
 ['A    Keep the entrances','11.40 / 11.40 in','0 / 0','Adds 7.16 sq ft over Bay 5 beyond the stair. Meets the shifted hanger.'],
 ['B    Hold the near turns','11.40 / 11.40 in','3.70 / 2.30','F1 enters the timber and glass screen by 0.39 sq ft in projection.'],
 ['C    Pull F1 forward','11.04 / 11.40 in','2.95 / 2.30','Clears that screen. F1 needs rear service space. F2 clips the lift.'],
 ['D    Shift F2 sideways','11.04 / 11.40 in','As C, F2 out 5.28 in','Clears the shaft but puts 2.95 sq ft of structural slab in the head zone.']])
note(32,487,289,'Keep the work visible','C retains the 486.56 sq ft room and two tables. Including the links and both turns gives 638.38 sq ft gross, or 600.94 beyond the two 18.72 sq ft original landings. The previous addition was 597.66 sq ft.')
note(351,487,284,'Why use C for review','C limits the added floor to 3.28 sq ft more than the inset and avoids moving the enclosure. F1 exceeds the tread benchmark by only 0.04 in. That leaves little construction tolerance. Test more going next.')
note(673,487,290,'What remains open','The stair still covers part of a worktop. There is no proven way through the gallery, no middle lift stop and no independent exit pair. Retain the existing architecture while these questions are open.')
page('02    /    STAIR SECTIONS','Four short climbs replace each pair of high flights.','Unfolded longitudinal sections follow each run centre and the 180-degree turn. Red marks conflicts across the width, including those off the centreline.')
def longitudinal(j,x):
 label(x,127,['F1    /    Beside Bay 5','F2    /    Beside the lift'][j])
 rows,ps,r=scheme(j)
 p=lambda u,v:(x+6+6.15*u,383-6.15*v)
 u=0
 for k,(start,z,d0) in enumerate(rows):
  y=levels[k];ris=Fq[k];end=levels[k+1];dy=(end-y)/ris
  dist=(ris-1)*r;pad=[3.8,7.8,3.8,3.8][k]
  if k==0:wire([p(-.6,y),p(0,y)],ink,2)
  for i1 in range(ris):
   v=y+dy*i1
   wire([p(u+i1*r,v),p(u+i1*r,v+dy),p(u+min(i1+1,ris-1)*r,v+dy)],ink,1.25)
  wire([p(u+dist,end),p(u+dist+pad,end)],gold,2.5)
  wire([p(u,y+dy+3),p(u+dist,end+3),p(u+dist+pad,end+3)],slate,1)
  wire([p(u,y+dy+H),p(u+dist,end+H),p(u+dist+pad,end+H)],teal,.9,'[3 2]')
  # Retained horizontal surfaces on the actual run centre.
  for s0,hh,col in [(ceil,24.985,slate),(slab,30.122,sub),(up,30.493,teal)]:
   route=LineString([coords(j,start,z),coords(j,start+d0*dist,z)])
   for segment in sh.get_parts(s0.intersection(route)):
    if segment.length<.003:continue
    i1,i2=[route.project(Point(a)) for a in (segment.coords[0],segment.coords[-1])]
    wire([p(u+i1,hh),p(u+i2,hh)],col,1.7)
   if k in (0,2,3):
    route=LineString([coords(j,start+d0*dist,z),coords(j,start+d0*(dist+pad),z)])
    for segment in sh.get_parts(s0.intersection(route)):
     if segment.length<.003:continue
     i1,i2=[route.project(Point(a))for a in (segment.coords[0],segment.coords[-1])]
     wire([p(u+dist+i1,hh),p(u+dist+i2,hh)],col,1.7)
  for n,(geom,mn,mx)in dr[j]['R'+str(k+1)].items():
   if n in [135,131]:continue
   lo,hi=sorted([(geom.bounds[idx]-start)*d0 for idx in [0,2]])
   if n==130:
    wire([p(u+lo,y+1),p(u+lo,end+4),p(u+hi,end+4),p(u+hi,end)],hot,1.5)
   else:
    yy=24.985 if n==136 else 30.493
    wire([p(u+lo,yy),p(u+hi,yy)],hot,2.4)
  if k==2:wire([p(u+dist,24.985),p(u+dist+pad,24.985)],hot,2.4)
  if k==3:
   ob=dr[j]['P4'][1][0].bounds
   for x3 in [ob[0],ob[2]]:wire([p(u+start-x3,end),p(u+start-x3,end+H)],hot,2.3)
  txt(*p(u+dist*.4,-1.32),str(ris)+' rises',9,sub)
  if k in (0,1,3):txt(*p(u+dist-2,end-3),['+8.97','+16.20','','+30.65'][k],9.5,gold,True)
  if k==2:txt(*p(u+dist-3,end-3.2),'+23.43',9.5,gold,True)
  u+=dist+pad
 txt(x+6,193,'Slab underside  +30.12',9,sub)
 txt(x+6,223,'Ceiling  +24.99',9,sub)
 txt(x+1,401,'+1.19',8,ink)
for j in range(2):longitudinal(j,32+481*j)
key(32,421,ink,'Step profile');key(160,421,gold,'Landing');key(272,421,slate,'Rail or retained skin');key(472,421,teal,'Dashed 80 in above nosings');key(712,421,hot,'Blocked width')
note(32,451,289,'Rise and going','Ground +1.184582, studio +16.196965 and gallery +30.653333 ft. The old climbs rise 15.012 and 14.456 ft. The inset GLB gives 10.944 and 11.400 in between leading edges. F1 falls short by 0.056 in. The original unshortened pair was 11.40 in.')
note(351,451,284,'New landings','The 53 rises average 6.672 in. Four runs of 14, 13, 13 and 13 reach +8.968781, +16.196965, +23.425149 and +30.653333 ft. The first climb rises 7.784 ft and the others 7.228 ft. Each stair has 49 separate treads plus four arrival surfaces.')
note(673,451,289,'Available width','Each run is 45.6 in wide before rails. The 45.6 in deep pads match the gross width. The turn spans 93.6 in. The 1.56 in handrails leave about 41.2 in between faces. The slab finish is 0.03 ft above datum at grade and part of F2. Reconcile the first and final rises.')
page('03    /    OVERHEAD INTERFERENCE','The new rests do not clear the ceiling or upper threshold.','Each strip looks down on the return flight. Dimensions run along the stair from its original first nosing. The climb goes left toward the gallery.')
for j in (0,1):
 x=32+481*j;label(x,129,'F%d    /    Local relief study'%(j+1))
 for k0,(k0id,title)in enumerate([(136,'Workshop ceiling'),(139,'Upper floor finish')]):
  y=152+116*k0
  txt(x,y,title,10.5,ink,True);txt(x+248,y,'Removal trial     %.2f sq ft'%trims[j,k0id].area,10.5,hot,True)
  q=frame(x,y+4,440,66,(-6,1.7,30,6.3))
  pg0=lambda v:q((np.array(v)-axes[j][0])@axes[j][1].T)
  for num,h0,y1 in steps(j):
   if num>=28:paint(h0,pg0,light,slate,.56)
  for h0 in pads4(j)[2:]:
   paint(h0.intersection(R4(j,-6,2.1,30,5.9)),pg0,sand,gold)
  paint(trims[j,k0id],pg0,hot,hot,.62)
  paint(mapq(j,dr[j]['P4'][1][0]),pg0,ink,ink)
  if not k0:
   old=hull(alt[j]['switchback tread 42'])
   paint(old,pg0,None,teal,1.55,'[3 2]')
   paint(next(p0 for ix,p0,y0 in steps(j)if ix==43),pg0,None,ink,1.25)
  for pos in [0,5,10,15,20,25]:
   xp,yp=q((pos,5.9));wire([(xp,yp+2),(xp,yp+5)],sub,.55);txt(xp-3,yp+16,str(pos),9,sub)
key(32,369,hot,'Local trim');key(171,369,ink,'Top wall or new rise 43');key(407,369,teal,'Dashed old tread 42');key(655,369,gold,'Landings')
note(32,395,285,'Where headroom disappears','The earlier zero-based tread 42 reaches +25.093 ft inside the +24.985 to +25.145 ft ceiling. Its overlap is 1.37 sq ft on F1 and 0.71 on F2. In C, rise 43 at that height meets 3.50 and 3.61 sq ft. Both have zero clear headroom. The +23.425 rest has only 18.7 in under the low edge.')
note(350,395,291,'Extent of the cut','The 80 in band first meets the ceiling on run 3 at stations 21.26 and 22.58 ft. The nosing line crosses its underside at 7.35 and 8.34 ft on run 4. Finish clips the upper run on both stairs. F1 has as little as 2.1 in there. F2 meets the finish. No structural slab cut is indicated over the four runs in C.')
note(671,395,293,'A local trim cannot fix the arrivals','At F1 the wall occupies 2.86 sq ft of the top pad. Glass and steel also project into it. At F2 the wall crosses 0.16 sq ft and finish covers 2.74 sq ft of the pad. The lift wall reaches 4.64 in into F2 run 2. Both stairs lose full width. Neither exterior nor lift has been cut.')
txt(32,518,'Earlier inset, full width    /    Clearance on both upper climbs fell to zero at the ceiling and finish. F2 already entered the shaft edge on the first climb.',10.4,sub)
txt(32,536,'Proposed, full width    /    F1 runs 1 and 2 and F2 run 1 clear the overhead test from finished grade. Both studio turns clear it. F2 run 2 meets the shaft.',10.4,sub)
txt(32,557,'Scene 03 removes only the shaded ceiling and finish patches, including rail and stringer contact. It keeps the slab and wall conflicts.',10.4,sub)
txt(32,574,'These are geometric lower bounds for study. Edge framing, tolerances, fire separation, services and ceiling support need separate design.',10.4,sub)
page('04    /    OCCUPATION AND SUPPORT','Eight people can sit down. A pulled chair blocks the passage.','All eight seats are occupied in the model. The front aisle is the only through passage. An 18 in pullback is a furniture test, independent of exit sizing.')
def occupancy():
 q=frame(32,145,480,183,(-1,4,31,17.3))
 label(32,126,'STUDIO    /    Seated, pulled back and passing')
 paint(room.intersection(box(-1,4,31,17.3)),q,'#F8F3E8',gold)
 paint(box(-1,5.14,31,8.14),q,pale)
 for coords0 in guards4:paint(LineString(coords0).intersection(box(-1,4,31,17.3)),q,None,ink,1.5)
 for x in tableXs:paint(box(x-3.75,tz-1.4,x+3.75,tz+1.4),q,sand,gold)
 for x,z,di in seats:
  seat=box(x-.74,z-.74,x+.74,z+.74)
  paint(seat,q,teal)
  paint(translate(seat,0,di*1.5),q,None,hot,1.4,'[3 2]')
  dot(q((x,z)),4.4,'#FFFFFF')
 for x in (10,20.02):
  paint(Point(x,6.32).buffer(1),q,None,ink,1.25)
 arrow(q((11.5,6.55)),q((17,6.55)),mint)
 txt(32,342,'Blue seats      /      Red pullback      /      24 in person      /      Green 36 in passage test',10,sub)
 label(545,126,'WORKSHOP    /    Proposed supports against the benches')
 lim=(-15,-12,38,18);q=frame(547,140,404,190,lim);bd=box(*lim)
 paint(newdeck,q,sand,gold,.5)
 for h0 in bays.values():
  for key0 in ('work','rack'):paint(h0[key0].intersection(bd),q,light,slate,.45)
 for a,b in beams:paint(beamshape(a,b),q,gold)
 for h0 in columns:paint(h0,q,ink,ink,1.25)
 for j in (0,1):paint(core(j).intersection(bd),q,None,teal,.7,'[2 2]')
 paint(newdeck.intersection(work),q,hot,hot)
 mark(q,(33.12,-7.7),'Bay 5',-49,2,hot);mark(q,(-7.8,9),'F2',-41,-39,teal)
 txt(545,342,'Nine posts      /      Beam grid      /      Red overlap with the existing bench',10,sub)
occupancy()
note(32,376,287,'Check one chair at a time','Two 7.5 by 2.8 ft tables have four 17.8 in chairs each. The trial moves the tables 1.2 in toward the passage. All four front gaps are 38.7 in and the four rear gaps 22.2 in. A pulled seat leaves 20.7 or 4.2 in. Even the 24 in passing test fails then. Test end seating or fewer seats before specifying furniture.')
note(350,376,290,'Keep the worktop clear','The room and bridge avoid worktops. The F1 turn still projects over 9.34 sq ft of Bay 5, all within the earlier stair footprint. The high return extends above Bay 13 by 2.22 sq ft of top and 3.58 of rack. F1 takes 1.34 sq ft of the Bay 13 rear service strip at the first two rises and foot. F2 misses the benches.')
note(670,376,294,'Check support before adding load','The nine posts take 2.82 sq ft. They miss the sampled ground routes by 0.88 ft and work zones by 0.64 ft. The F1 beam projects about 15 ft past the post. F2 uses a skew transfer below the turn. Verify both bearings, new rest supports, stringers, deflection, lateral restraint and foundations.')
txt(32,528,'Bay 5 has at least 12.79 ft from finish to the trial beam under the turn. The moved light hanger clears the deck edge by 1.18 ft after a 1.25 ft shift.',10.2,sub)
txt(32,545,'The unshifted hanger has 0.17 ft to the turn. Check the channel and service access before moving it. No new member crosses the tested 80 in stair envelope.',10.2,sub)
txt(32,562,'Low space under the first runs covers 43.2 and 44.6 sq ft. Keep it out of circulation. The 11.62 ft cart trace remains beyond the insert. Verify turning,',10.2,sub)
txt(32,577,'the reader, transfer head and sliding sash at handoff. A clear path to the cart station alone would not demonstrate operating or maintenance space.',10.2,sub)
page('05    /    ROUTES','Two stairs do not establish two independent ways out.','Distances below are traced study lengths in feet. Broken routes are included to show where they fail. They cannot count as usable exits.')
label(32,126,'GROUND    /    Candidate paths to actual door centres')
q=frame(32,133,443,182,(-87,-39,14,17))
paint(floor.intersection(box(-87,-39,14,17)),q,'#EDF2F4',slate)
for j in (0,1):
 paint(core(j).intersection(box(-87,-39,14,17)),q,sand,gold)
 p0=trk(j);c=(teal,mint)[j]
 paint(p0,q,None,c,2.2)
 mark(q,p0.coords[0],['F1','F2'][j],10,17,c)
 d0=u['doors'][j];td=X(d0['target']);xx=X(d0['outside'])
 mark(q,td,d0['id'],-11,22,ink)
 wire([q(td),q(xx)],c,1.15,'[4 2]')
paint(trk(0,False,True),q,None,gold,1.15,'[4 2]')
paint(substring(trk(1),trk(1).length-10,trk(1).length),q,None,hot,2.2)
key(32,332,gold,'F1 alternate');key(161,332,hot,'Shared last 10 ft to S2');key(351,332,slate,'Floor edge')
label(504,126,'GALLERY    /    Six S-06 samples and two S-07 samples')
q=frame(511,137,434,173,(-49,-36,66,17))
paint(slab.intersection(box(-49,-36,66,17)),q,'#EDF2F4',slate)
for j in (0,1):
 paint(pads4(j)[4],q,sand,gold)
 range0=u['upper'][6*j:(6 if not j else 8)]
 for rec in range0:
  line0=LineString([*X(rec['q']),lane(j)[3]])
  l0=rec['check']['breaks'][0]['at']
  paint(substring(line0,0,l0),q,None,(teal,mint)[j],1.3)
  paint(substring(line0,l0,line0.length),q,None,hot,1.4,'[3 2]')
  dot(q(line0.coords[0]),2.6,(teal,mint)[j])
 mark(q,X(rec['check']['breaks'][0]['v']),'F%d gap'%(j+1),12,18,hot)
key(504,332,teal,'S-06');key(609,332,mint,'S-07');key(709,332,hot,'Loss of width or support')
grid(32,359,[213,125,103,105,110,102,170],[
 ['Start and assumed exit','To stair','Stair','Ground','To door','Beyond','Total to X 1030'],
 ['Studio west / F1 to S1','45.90','35.07','34.23','115.20','80.95','196.15'],
 ['Studio west / F2 to S2','10.67','35.70','20.89','67.25','69.01','136.26'],
 ['Studio east / F1 or F2','30.90 / 25.67','as above','as above','100.20 / 82.25','as above','181.15 / 151.26'],
 ['S-06 / F1 to S1','29.08 to 90.49','73.06','34.23','136.37 to 197.78','80.95','217.32 to 278.73'],
 ['S-07 / F2 to S2','13.19 to 44.19','74.29','20.89','108.37 to 139.37','69.01','177.38 to 208.38']])
para(32,487,447,'The studio traces start in the passage at local (2, 6.64) and (17, 6.64). Add the path from the seat. A rear seat can already fail there. The 36 in turn fits on the floor but touches the F1 guard. The ground traces pass a 36 in test at S1 and S2. Both hit steel at 39 in. Verify swings and hardware.',10.6)
para(513,487,451,'The upper paths lose width near site (1142, -2444.8) and (1118, -2408). A direct link between top pads leaves 72.84 sq ft of the 3 ft strip off the slab. Via the studio, the longest shared upper paths before a choice would be 128.5 and 82.8 ft. Even the shorter one fails at the approach. No step-free middle route exists.',10.6)
txt(32,563,'The stair lengths include inclines and flat walks between landing centres. S1 and S2 have 22 ft aprons, then 58.95 and 47.01 ft to the street reference.',10,sub)
txt(32,578,'Those distances assume a clear path. The route tests do not confirm legal public access. A third way out and independent upper access remain open.',10,sub)
page('06    /    DECISIONS AND EVIDENCE','Resolve the top connections before advancing the studio.','Review C for its compact plan only. Resolve both gallery approaches, the shaft edge and workshop access before selecting a stair or committing floor area.')
label(32,130,'STUDIO CRITERIA    /    Assignment 4, page 3')
para(32,152,438,'Test the sprinklered campus at the Client C evening peak of about 800. For the assignment, test three exits against that peak. If 501 to 1,000 occupants are assigned to one story, the 2024 IBC table calls for three exits or access to exits. The campus figure is not the load on this studio or proof of story capacity.',11)
para(32,246,438,'S1 and S2 are only 38.13 ft apart. Of the four door centres, S1 and S4 are most remote at 293.49 ft. S1 to S3 gives 178.95 ft, S2 to S3 144.41 ft, S2 to S4 271.62 ft and S3 to S4 163.66 ft. The full set spans 149 ft, but the nearby pair fails it. No connected third route has been demonstrated.',11)
para(32,342,438,'Travel to the two nearby doors would be under 300 ft for the samples on page 5. The longest shared approach exceeds the roughly 100 ft choice target. The alternate 73.79 ft ground walk from F1 to S2 joins the F2 path for its last 10 ft. Earlier S3 and S4 searches stop 114 and 232 ft short. Beyond the aprons, landscape and floor-edge breaks occur about 2 and 3 ft farther on. Confirm grade, public access and discharge.',10.9)
label(512,130,'MODEL TEST    /    S015-Stair-Study.glb')
para(512,152,450,'Scene 01 keeps the ceiling, slab and nearby enclosure. Scene 02 removes context to show work and stair positions. Scene 03 tests local cuts only. Select one scene at a time. The closed lift has stops at grade and gallery. The gold 3.5 by 7.25 ft opening is a proposal against solid construction. A front landing like the existing one would overlap F2 by 28.6 sq ft. Check the door, car, turning space, controls and accessible egress.',10.9)
para(512,271,450,'The 547,213 source triangles were tested in feet. The original stair groups were isolated. Trial runs replace them only in the study. Check each full 3.8 ft strip from a tread before the first riser to the landing. Clip triangles against the sloped nosing line and 80 in above it, then test flat landings, tread plates, rail and carriage contacts. Guards, intermediate bearings and rail extensions are schematic.',10.9)
para(512,381,450,'Section A runs from local (-42, 11.65) to (39, 11.65), looking toward decreasing Z to -55 ft. It cuts 81.00 ft of ground, 66.77 ft of ceiling and 50.85 ft of slab in total. The site key uses B1 sheet 02 geometry and the actual inset outline. Print full size. All three boards and the GLB are proposals.',10.7)
txt(32,457,'PDF check    /    42.7 ft measures 768.6 pt on plan and 576.45 pt in section. The 20 ft bars measure 360 and 270 pt. Both axes verified at 100 percent.',10,teal)
wire([(32,466),(968,466)],line)
txt(32,484,'BENCHMARKS AND SOURCES',10,teal,True)
def cite(x,y,message,url):
 txt(x,y,message,10.2,teal,True);r0=f.Rect(x,y-11,x+f.get_text_length(message,fontname='hebo',fontsize=10.2),y+2)
 pg.insert_link(dict(kind=f.LINK_URI,from_=r0,uri=url) if False else {'kind':f.LINK_URI,'from':r0,'uri':url})
cite(32,503,'2024 IBC Chapter 10','https://codes-conv.iccsafe.org/content/IBC2024V2.0/chapter-10-means-of-egress')
txt(151,503,'Table 1006.3.3 and sections 1011.3, 1011.5.2, 1011.6 and 1011.8. Test 80 in clear, 4 to 7 in rises, 11 in going and 12 ft maximum rise.',10,sub)
txt(32,519,'Landing width follows the stair. Depth uses the lesser of stair width and 48 in. The 45.6 in target assumes this width is adequate. Capacity is unresolved.',10,sub)
cite(32,535,'Florida Building Commission','https://www.floridabuilding.org/c/default.aspx')
txt(185,535,'Confirm the governing edition, local amendments, use, load, protection and accessibility with the reviewing authority. No code finding.',10,sub)
txt(32,551,'Design 7 Rev 002  /  Assignment 3 p. 3, Client C  /  Assignment 4 §2.2  /  Production 3.1 pp. 2, 14-17  /  B1 p. 2  /  S015.1 and Middle Floor Study.',10,sub)
txt(32,568,'Core, N4, program displacement, facade, site access, landscape, stairs and all other unapproved decisions remain pending. No geometry adopted.',10,sub)
pdf.save(dst/'S015-Stair-Comparison.pdf',garbage=4,deflate=True)
for j,p0 in enumerate(pdf):
 p0.get_pixmap(matrix=f.Matrix(.77,.77)).save(t4/f'rec{j}.png')
