from proof import *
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
d=rd(out/'Measurements.json')
def frame(x,y,w,h,lim):
 a,b,l,r=lim;z=min(w/(l-a),h/(r-b))
 return lambda q:(x+w/2+(q[0]-(l+a)/2)*z,y+h/2+(q[1]-(r+b)/2)*z)
def plan(q,lim,area):
 band=box(*lim)
 for k,h in bays.items():
  for nm in ['work','rack']:
   paint(h[nm].intersection(band),q,light,slate)
  if band.contains(h['work'].centroid):
   x,y=q(h['work'].centroid.coords[0]);txt(x-4,y+4,str(k),9,ink,True)
 for j in (0,1):
  paint(land[j].intersection(band),q,slate,sub)
 paint(area,q,sand,gold,.85,None,.60)
 for x in tableXs:paint(box(x-3.75,tz-1.4,x+3.75,tz+1.4),q,'#FFFFFF',gold) if area is deck else None
 if area is full:
  for idx in range(2):paint(hull(stud[18][12*idx:12*idx+12]),q,'#FFFFFF',gold)
 if area is full:
  for idx in range(16):paint(hull(stud[19][12*idx:12*idx+12]),q,teal)
 else:
  for x,z,s0 in seats:paint(box(x-.74,z-.74,x+.74,z+.74),q,teal)
def label(x,y,s):txt(x,y,s,11,teal,True)
def mark(q,p,text,dx,dy,col=ink):
 x,y=q(p);dot((x,y),2.3,col);wire([(x,y),(x+dx,y+dy)],col);txt(x+dx+3 if dx>0 else x+dx-4-f.get_text_length(text,fontname='hebo',fontsize=10),y+dy+3,text,10,col,True)
def row(x,y,fields,widths,color=ink,header=False):
 for z0,w in zip(fields,widths):
  assert f.get_text_length(z0,fontname='hebo' if header else 'helv',fontsize=10.2)<w,(z0,w)
  txt(x,y,z0,10.2,color,header);x+=w
page('01   /   FLOOR OPTIONS','Two tables fit on a smaller floor. The stair connections are conditional.','The supplied floor would cover five worktops in plan. The inset option retracts the edges and keeps the existing workstations in place.')
lim=(-14,-12,43,21)
for j,h in enumerate([full,deck]):
 x=32+j*483;q=frame(x,136,446,216,lim)
 label(x,125,['A    /    Supplied footprint, 736.5 sq ft','B    /    Inset floor, 597.7 sq ft including the rebuilt turn'][j])
 plan(q,lim,h)
 paint(h.intersection(work),q,hot,hot,.9)
 if j:paint(h.intersection(work),q,teal,teal,.9)
 for h0 in [lobby,turn,main] if j else []:paint(h0,q,None,slate,.55,'[3 2]')
 if not j:
  for idx in [2,5,7,11,13]:
   a0=h.intersection(bays[idx]['work']).centroid;dot(q(a0.coords[0]),3.2,hot)
 key(x,367,gold,'Floor');key(x+82,367,teal,'Eight places');key(x+186,367,slate,'Existing turns');key(x+301,367,hot if not j else teal,'Overlap' if not j else 'Prior stair cover')
wire([(32,380),(968,380)],line)
note(32,401,282,'A    /    14 by 44.5 ft','The 623 sq ft rectangle plus 113.5 sq ft of links projects over 15.48 sq ft of bench tops at bays 2, 5, 7, 11 and 13. Bay 5 alone accounts for 7.13 sq ft. The 1 ft slab clears the fixed machines but crosses light hanger 242. The supplied F2 infill overlaps the skew landing by 0.15 sq ft. These are projections, not measured losses of usable floor.')
note(350,401,285,'B    /    Follow the bench edges','The 42.7 ft span is 11.75 ft deep, stepping back to 9.9 ft at F2. The room covers 486.6 sq ft. About 358 sq ft remain after deducting the tested walking strip, before furniture clearances. Links and turn take 111.1 sq ft. About 590.2 sq ft lie outside prior tread footprints. Only 1.69 sq ft of worktop remain under B, already beneath F1. No new bench or rack cover.')
note(668,401,298,'What remains open','The new footprint covers 18.81 sq ft of operator strips and 1.35 sq ft of rear service strips. The study keeps the worktops open to their previous heights. It cannot promise full height over every surrounding aisle. Do not enclose the room yet. Check privacy at the railing, sound from machinery and borrowed daylight in a mock-up. A physical model should test these before changing the facade.')
page('02   /   TURN AND RETURN','Both middle arrivals fit in plan. The upper flight still meets the ceiling.','The plans trace a 3 ft moving width through both turns at +16.197 ft. These are geometric probes only. Checks include ceiling and finishes omitted from the cutaway.')
for j,lim in enumerate([(26,-11.4,37,1.2),(-14,1.1,-3,13.7)]):
 x=32+483*j;q=frame(x,149,191,218,lim);band=box(*lim);label(x,127,['F1    /    Shorten both runs','F2    /    Support the skew edge'][j])
 paint(deck.intersection(band),q,sand,gold)
 paint(land[j],q,light,teal)
 for n,h in alt[j].items():
  if 'tread' in n:paint(hull(h).intersection(band),q,light,slate)
  if n.startswith(('rail','baluster')):paint(hull(h).intersection(band),q,ink)
 for gg in guards:paint(LineString(gg).intersection(band),q,None,ink,1.2)
 paint(rectline(turnPaths[j]),q,mint,None,.3,None,.33)
 for a0,b0 in zip(turnPaths[j].coords,list(turnPaths[j].coords)[1:]):arrow(q(a0),q(b0),teal)
 paint(to1.intersection(band) if not j else toL.intersection(band),q,None,gold,1,'[2 2]')
 if not j:
  dot(q(rod.centroid.coords[0]),3.4,hot);dot(q(translate(rod,*vrod).centroid.coords[0]),3,mint)
  para(x+206,157,228,'Keep the stair feet, upper thresholds and elevations. Reduce both horizontal runs by 4% about the first nosing. Horizontal spacing drops from 0.950 to 0.912 ft. This moves the inner handrail end back to local X 31.03. Add a 0.98 ft head to the 2.40 ft landing. Turn at X 32.78.',10.8)
  para(x+206,275,228,'Red marks rod 242. Shift it 1.25 ft along an extended light channel to green. This leaves 1.18 ft to the new edge. Review the fixing, cable, task lighting and revised stair pitch.',10.8)
 else:
  para(x+204,157,240,'Keep both existing flights. Extend the floor across the angled joint with a tapered infill, about 0.03 to 0.065 ft wide. The 3 ft turn needed 8.10 sq ft outside the old treads and landing here. A transfer beam carries the outer edge past the old landing.',10.8)
  para(x+204,280,240,'Both sweeps now have surface support. Existing or revised inner rails clear by 0.11 ft or more. At F1 the new edge rail has under 0.01 ft spare after its radius. Redetail before relying on it.',10.8)
wire([(32,386),(968,386)],line)
label(32,408,'FULL ASCENT    /    27 rises to review, 26 more to the upper floor')
for j,(h,k)in enumerate([(alt[0],139),(alt[1],141)]):
 x=33;y=458+j*48;txt(x,y,'F'+str(j+1),11,ink,True)
 for i0 in range(53):
  xx=x+28+i0*8.25;r0=d['overhead']['0-1' if j==0 else '1-0'].get(str(i0),{})
  for kk,clr,dy in [('136',hot,-19),(str(k),gold,-9)]:
   cc=light if kk not in r0 else clr
   pg.draw_rect(f.Rect(xx,y+dy,xx+7.5,y+dy+8),color=None,fill=rgb(cc))
   if kk in r0 and r0[kk][2]:dot((xx+3.75,y+dy+4),1.75,ink)
  if i0 in [0,26,30,40,42,52]:txt(xx-1,y+9,str(i0),8,sub)
key(32,546,hot,'Ceiling');key(110,546,gold,'Finish');key(191,546,light,'No hit in these layers');dot((349,543),2,ink);txt(359,546,'Within middle 3 ft',10,sub)
txt(32,570,'Source tread IDs. Full 3.8 ft width tested every 0.05 ft across and 0.10 ft along.',10,sub)
para(534,407,432,'At tread 42 the top is +25.093. The ceiling runs from +24.985 to +25.145. The step actually passes through it. The previous 0.052 ft ray hit the top skin. B increases F1 overlap from 0.71 to 1.37 sq ft. F2 stays at 0.71. The upper finish projects over both outer edges here. Neither slab face covers the tread.',10.7)
para(534,494,432,'A local 42 trim alone leaves ceiling interference along the outer strips of 30-41. Test a continuous edge relief separately. Finish also intrudes at 40-52 and caps part of 52 by 0.03 ft. Treads 40-52 stay inside the structural opening. At the upper landing the slab overlaps 0.38 sq ft per stair. Check bearing and return walls before widening either opening.',10.7)
page('03   /   STRUCTURE AND ACCESS','Carry the narrow edges to ground and test a side stop at the lift.','The nine trial posts avoid the modeled equipment, lighting and sampled routes. The projecting end below F1 still needs an engineered support solution.')
lim=(-15,-12,38,19);q=frame(31,136,528,266,lim);band=box(*lim)
label(32,123,'SUPPORT PLAN    /    Looking through the floor')
paint(deck,q,sand,gold)
for h in bays.values():
 for key0 in ('work','rack'):paint(h[key0].intersection(band),q,light,slate)
for r0 in paths:paint(r0.buffer(1.5).intersection(band),q,mint,None,.5,None,.19)
for a0,b0 in beams:paint(beamshape(a0,b0),q,gold)
for r0 in columns:paint(r0,q,ink,ink,1.2)
for j in (0,1):paint(land[j],q,None,teal,1.4)
mark(q,(32.98,-8.3),'F1',-29,7);mark(q,(-8.4,10.3),'F2',-28,15)
key(32,414,ink,'Trial post');key(124,414,gold,'Beam');key(200,414,slate,'Equipment');key(303,414,mint,'Walk below');key(427,414,teal,'Turn')
label(602,123,'LIFT    /    Face the lobby, away from F2')
q=frame(594,135,368,193,(-20,-3.5,-.5,6.9))
paint(side,q,sand,gold);paint(land[1].intersection(box(-20,-3,-.5,6.9)),q,light,slate)
paint(hull(T[K==130]),q,light,slate);paint(hull(T[K==130]).buffer(-.40),q,'#FFFFFF',slate)
paint(hull(T[K==132]).intersection(box(-20,-3,-.5,6.9)),q,None,hot,1.1,'[3 2]')
paint(toL,q,None,teal,1.5,'[4 2]');wire([q((shaftX(z),z))for z in (-1.11,2.39)],gold,3.3)
paint(Point(-8.9,.62).buffer(2.5),q,None,teal,.7)
txt(*q((-17.1,.75)),'Shaft',10,ink,True)
txt(*q((-10.1,1.85)),'5 ft test',9,sub)
txt(*q((-17.8,5.7)),'Front landing',9,hot)
para(601,347,353,'A repeat of the existing front platform would overlap F2 by 28.6 sq ft in plan. The supplied side lobby stops 0.17-0.29 ft short of a solid wall. B bridges the taper. The gold line tests a 3.5 ft by 7.25 ft door. The circle tests space only.',10.8)
wire([(32,433),(968,433)],line)
note(32,455,283,'Gravity path to test','A 1 ft deck bears on trial beams down to +14.01 ft. Posts reach the floor at +1.215. At F2 a member below the skew edge spans to the south post and lobby header. At F1 the long projection is about 15 ft. Check uplift, lateral restraint, connections, footings and the existing carriage toes in the floor.')
note(350,455,289,'Space below and above','The trial posts clear the tested circulation strips by at least 0.88 ft and operating zones by 0.64 ft. The cart station lies outside this bay. Check moving equipment and rear access at 5, 8 and 12 separately. Ceiling covers 482.5 sq ft at 8.79 ft clear. The remaining area is not proven open to sky.')
note(672,455,293,'Vertical access remains open','The shaft rises through this level. The model has no door, car stop or sill here. Verify car orientation, guides, controls, door pockets and landing support with the lift designer. The proposed side entrance may require a different car. No lift route is counted as an exit.')
page('04   /   ROUTE CHOICE','Two destinations are visible. Neither level has two verified exits.','Each middle-floor table has a common lead-in to the passage. The upper suites still depend on separate, interrupted approaches to their own stairs.')
label(32,126,'MIDDLE FLOOR TO GROUND    /    Broken line beyond the apron')
q=frame(32,138,491,300,(-107,-82,40,21))
paint(floor.intersection(box(-105,-80,39,19)),q,light,slate)
paint(deck,q,sand,gold)
for h in alt:paint(union([hull(v0)for n,v0 in h.items() if 'tread' in n]),q,None,slate)
for j,r0 in enumerate([to1,to2]):
 col=[teal,mint][j]
 end=X([st[j]['tread'][0]['x'],st[j]['tread'][0]['z']]);mid=list(r0.coords)
 wire([q(z)for z in mid+[end]],col,1.8)
 wire([q(end)]+[q(z)for z in paths[j].coords],col,1.9)
 door=u['doors'][j];a0,b0,c0=X([door['target'],*door['street']]);arrow(q(a0),q(b0),col)
 wire([q(b0),q(c0)],col,1.4,'[3 2]')
 mark(q,a0,door['id'],-32 if j else 14,18 if j else -21,col)
 mark(q,c0,'X 1030',6,-11,col)
 mark(q,end,'F'+str(j+1),18 if not j else -20,-24,ink)
paint(paths[2],q,None,hot,1,'[2 2]')
paint(aisle,q,None,gold,1.8)
for x in tableXs:
 paint(box(x-3.75,tz-1.4,x+3.75,tz+1.4),q,gold)
 wire([q((x+4.8,tz)),q((x+4.8,6.64))],gold,1.3)
key(32,454,teal,'F1 to S1');key(134,454,mint,'F2 to S2');key(229,454,hot,'F1 alternate to S2');key(372,454,gold,'Studio')
label(558,126,'UPPER GALLERY    /    Two sample approaches')
q=frame(555,141,407,197,(-44,-26,35,19));band=box(-44,-26,35,19)
paint(up.intersection(band),q,light,slate)
for j,h in enumerate([u['upper'][0],u['upper'][-1]]):
 col=[teal,mint][j];p0=X(h['q']);pin=X(h['check']['breaks'][0]['v'])
 paint(hull(stairs[j]['upper arrival landing']),q,sand,gold)
 pp=LineString(p0);at=pp.project(Point(pin))
 from shapely.ops import substring
 paint(substring(pp,0,at),q,None,col,1.7)
 paint(substring(pp,at,pp.length),q,None,hot,1,'[2 2]')
 dot(q(p0[0]),2.45,col);mark(q,pin,['F1 edge','F2 edge'][j],14 if j else -44,23,hot)
para(556,360,405,'Six S-06 traces first lose the tested width near (1142, -2444.8). Two S-07 traces break at (1118, -2408). F1 also meets a retained return. An inspector cannot rely on the other stair before descending. At F1 the wall leaves as little as 4.61 ft overhead across the upper landing. At F2 the gap is at the approach edge. The middle passage offers a later choice only after the shared flight.',11)
wire([(32,472),(968,472)],line)
para(32,493,447,'From each table end the common leg is 4.92 ft. Then follow the passage to F1 or F2. The F1 foot to S1 measures 39.55 ft. F2 to S2 measures 25.30 ft including the step-off. F1 to S2 is 79.11 ft and rejoins the other S2 route at (1106.36, -2398.81). The last 10 ft are shared. These are separate legs, not certified travel lengths.',10.9)
para(521,493,445,'S1 and S2 are 38.13 ft apart. At the modeled sills a 3 ft probe clears the jambs from +1.26 to +8.23 ft. A 3.25 ft probe hits steel at both. Prior checks follow 22 ft aprons and another 58.95 and 47.01 ft to X 1030. This street reference cannot establish discharge. Door operation, separation, public access and S3/S4 alternatives remain unresolved.',10.9)
page('05   /   DECISION RECORD','Reserve space for cores before counting any program gain.','The figures below use the B1 Southern planning envelope for the outer floors. The middle row is a local sensitivity test, not a whole-building area takeoff.')
label(32,134,'20-30% PLANNING TEST     /     Square feet')
widths=[205,125,125,121,124,111,130]
for k,row0 in enumerate([['Level and basis','Area basis','Core shown','Core share','20% target','30% target','Gap to 20%'],['Ground  +1.19   /   B1','11,952.0','528.9','4.43%','2,390.4','3,585.6','1,861.5'],['Review  +16.20   /   B','597.7','Unassigned','Pending','119.5','179.3','Unverified'],['Gallery  +30.65   /   B1','4,345.2','528.9','12.17%','869.0','1,303.6','340.1']]):
 y=166+27*k;row(32,y,row0,widths,sub if k==0 else gold if k==2 else ink,k==0);wire([(32,y+9),(968,y+9)],line,.45)
para(32,280,932,'The 111.1 sq ft of links and landing work are not a complete core. Even counting every foot as core would leave 8.4 sq ft to the lower target. For the supplied 736.5 sq ft option the target is 147.3-220.9 sq ft. Including the two existing turns brings B to about 635.1 sq ft and changes the range to 127.0-190.5 sq ft. Confirm the full middle-level gross boundary, stairs, lift, service and support allocations before choosing a core.',11.1)
note(32,367,282,'Program gained and displaced','Two tables and eight test seats are proposed. No new program is approved. No workstation is deleted. Nine posts take 2.82 sq ft at ground and the trial floor lowers headroom over parts of the working aisles. The gallery keeps inspection. Upper edge work, services, partitions, lift hardware and clearances may displace more program.')
note(350,367,282,'Source and method','The supplied GLB names the current S015.1 model by its matching SHA-256. Its local axes were transformed into project feet. Treads, posts, handrails and thresholds register within 0.000004 ft. The shaft in the supplied view is clipped. Tests used the full 547,213-triangle study and the earlier route and parent-model evidence.')
note(668,367,294,'Decision requested','Keep B for further testing only. First resolve the F1 pitch and guard, F2 edge transfer, equipment service zones, ceiling relief, top landings and exit continuity. Check a side-opening car before relying on the lift. Keep the original letters, exterior, height regions and earlier studies intact. The brief records no approval for this floor.')
wire([(32,531),(968,531)],line)
txt(32,552,'BASIS     /     S015.1 coordination record     +     B1 Floors and exit checks     +     supplied middle-floor study     +     Design 7, Revision 002',10,sub)
txt(32,571,'Architecture 494e541d     /     Southern 9071c4ff     /     Northern 5012c4a1     /     Local feasibility only. No accessibility, structural or fire approval.',10,sub)
pdf.save(out/'S015-Feasibility-Record.pdf',garbage=4,deflate=True)
for j,p0 in enumerate(pdf):p0.get_pixmap(matrix=f.Matrix(.85,.85)).save(t/f'r{j}.png')
