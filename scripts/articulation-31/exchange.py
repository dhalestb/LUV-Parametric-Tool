"""Graphic key and drawing layers shared by the reduced plans, print master and court study."""
import json
from pathlib import Path
from math import cos,sin,pi,hypot,dist,atan2
import court_geometry as geo

KEY=[
 ('SPACE AND LANDSCAPE',[('room','Occupied interior'),('arrival','Arrival or lobby'),('steps','Open steps and seating'),('garden','Planted terrace')]),
 ('BUILDING ELEMENTS',[('service','Service area'),('reserve','Reserve area'),('glass','Glazing'),('above','Overhead or suspended element')]),
 ('MOVEMENT AND EXITS',[('core','Stairs and lifts'),('walk','Primary pedestrian circulation'),('escape','Exit route to exterior landing'),('door','Proposed fire exit door')]),
 ('PUBLIC WAY AND VEHICLES',[('street','Public street edge'),('tie','Proposed connection to public way'),('fire','Fire truck and service drive'),('loading','Off-drive service bay')])]
def square(x,y,w,h):return [(x,y),(x+w,y),(x+w,y+h),(x,y+h)]
def unchanged(pt):return pt
def axis(F):return lambda p:F(geo.world(p))
def move(pt,x,y):return pt[0]+x,pt[1]+y

class Drawings:
 def __init__(self,packet):
  self.p=packet
 def ring(self,x,y,r,c,fill=None,l=.8):
  p=self.p;p.path(geo.circle(x,y,r,22),c,l,fill,loop=True)
 def arrow(self,a,b,c,w=1.4,size=6,shaft=True):
  p=self.p
  h=atan2(b[1]-a[1],b[0]-a[0])
  def at(dx,dy):return move(b,dx*cos(h)-dy*sin(h),dy*cos(h)+dx*sin(h))
  if shaft:p.path([a,at(-size*.56,0)],c,w)
  p.path([b,at(-size,-size*.50),at(-size*.76,0),at(-size,size*.50)],c,.3,c,loop=True)
 def patch(self,F,rings,k,scale=1):
  p=self.p
  if not rings:return
  if k=='above':
   for ring in rings:
    pts=[F(v) for v in ring]
    p.path(pts,p.K,2.9*scale,None,None,True);p.path(pts,p.ice,1.55*scale,None,[6*scale,3*scale],True)
   return
  c,b={'room':(p.blue,p.ink),'arrival':(p.ice,p.ocean),'steps':(p.L,p.ink),
       'garden':(p.ice,p.line),'service':(p.ice,p.ocean),'reserve':(p.L,p.K),
       'core':(p.G,p.ink),'loading':(p.W,p.line)}[k]
  p.poly(F,rings,c,.86*scale,b)
  if k in ['service','core','reserve','loading','garden','steps']:
   p.hatch(F,rings,c,max(3,round({'core':4,'service':4,'reserve':8,'loading':5,'garden':6,'steps':10}[k]*scale)),k in ['service','garden'])
   if k=='reserve':p.hatch(F,rings,c,max(4,round(8*scale)),True)
  if k=='arrival':p.poly(F,rings,p.ice,1.1*scale)
 def badge(self,x,y,tag,size=11):
  p=self.p;w=size*2.03;h=size*.78
  p.path([(x-w/2,y-h),(x+w/2,y-h),(x+w*.71,y),(x+w/2,y+h),(x-w/2,y+h),(x-w*.71,y)],p.K,1.4,p.G,loop=True)
  p.text(x,y+size*.35,tag,size,p.K,'B',1)
 def sample(self,key,x,y,z=1):
  p=self.p;w=39*z;h=14*z;end=x+w;seg=[(x,y),(end,y)]
  if key in ('room','arrival','steps','garden','service','core','reserve','above','loading'):
   self.patch(unchanged,[square(x,y-h/2,w,h)],key,z)
   if key=='garden':
    for dx in [10,26]:self.ring(x+dx*z,y,4*z,p.ice,p.ocean)
   if key=='steps':
    for j in [-1,0,1]:p.path([(x,y+j*3.2*z),(end,y+j*3.2*z)],p.W,.56*z)
  elif key=='glass':
   for dy in [-1.8,1.8]:p.path([(x,y+dy*z),(end,y+dy*z)],p.ice,1.12*z)
   for i in [0,.5,1]:p.path([(x+i*w,y-4*z),(x+i*w,y+4*z)],p.W,1*z)
  elif key=='door':self.badge(x+w/2,y,'N1',10*z)
  elif key=='street':
   p.area(x,y-h*.5,w,h,p.line);p.path(seg,p.L,.85*z,None,[6*z,3*z]);p.path([(x,y+h*.5),(end,y+h*.5)],p.W,z)
  elif key=='tie':p.path(seg,p.ice,1.7*z,None,[1.5*z,3*z])
  elif key=='fire':
   p.path(square(x,y-h/2,w,h),p.L,z,p.ink,loop=True)
   self.arrow((x+3*z,y+3*z),(end-3*z,y+3*z),p.W,z,5*z)
   self.arrow((end-3*z,y-3*z),(x+3*z,y-3*z),p.W,z,5*z)
  else:
   c=p.G if key=='walk' else p.W
   self.arrow(*seg,c,2*z,8*z)
   if key=='escape':self.ring(x+2*z,y,2.2*z,c,c)
 def legend(self,x,y,wide=False):
  p=self.p
  for j,(group,items) in enumerate(KEY):
   u=x+([0,720,1575,2310][j] if wide else 0);v=y+(0 if wide else j*135)
   p.bar(u,v,675 if wide else 316)
   p.text(u,v+(22 if wide else 17),group,15 if wide else 10.5,p.G,'B')
   for i,(k,label) in enumerate(items):
    b=v+(45+i*27 if wide else 36+i*25)
    self.sample(k,u+3,b,1.31 if wide else 1)
    p.text(u+(72 if wide else 57),b+(6 if wide else 4.2),label,17 if wide else 12.6,p.W)
 def bank(self,F,edges,z):
  p=self.p
  for i in range(len(edges)-1):
   ring=edges[i]+edges[i+1][::-1]
   p.poly(F,[ring],p.ice,.45*z,[p.ink,p.line,p.ocean,p.line][i])
  p.hatch(F,[edges[-2]+edges[-1][::-1]],p.blue,round(4*z),True)
  for edge in edges:p.path([F(v) for v in edge],p.ice,.63*z)
  for j in [12,23,32]:
   pt=tuple(.5*(x+y) for x,y in zip(edges[-1][j],edges[-2][j]))
   x,y=F(pt);rad=min(4.2*z,dist(F(edges[-1][j]),F(edges[-2][j]))*.51)
   self.ring(x,y,rad,p.ice,p.ocean,.57*z);self.ring(x,y,.53,p.ice,p.ice)
 def primary(self,F,pts,z=1,arrows=True):
  p=self.p
  xy=[F(v) for v in pts]
  if len(xy)<2:return
  p.path(xy,p.K,4.4*z);p.path(xy,p.G,2*z)
  if arrows:
   i=max(1,int(len(xy)*.63));self.arrow(xy[i-1],xy[i],p.G,size=7*z,shaft=False)
 def truck(self,F,pose,service=False):
  p=self.p
  rear,front=(9,21) if service else (13,29)
  def part(x1,x2,y1,y2,c,l=.52):
   r=[F(geo.body(pose,x,y)) for x,y in square(x1,y1,x2-x1,y2-y1)]
   p.path(r,p.K,l,c,loop=True)
  part(-4.25,4.25,-rear,front,p.W)
  part(-3.5,3.5,front-4,front-1,p.ink)
  part(-3.5,3.5,-rear+1,front-9,p.L)
  if not service:
   part(-2.1,2.1,-rear+2,front-6,p.ink)
   for j in range(-rear+3,front-6,3):part(-1.6,1.6,j,j+.52,p.W,.1)
 def court(self,F,study=False):
  p=self.p;U=axis(F);z=max(1,F.s/2.45)
  # The walk has a flush crossing. No seat, tree, raised kerb or bollard lies in the turning envelope.
  for _,edges in geo.banks():self.bank(U,edges,z)
  for line in geo.transitions(p.M):
   self.primary(U,line,z,False)
   for j in range(6,27,3):
    a,b=U(line[j-1]),U(line[j+1]);x,y=U(line[j])
    h=atan2(b[1]-a[1],b[0]-a[0]);dx,dy=sin(h)*3.8*z,cos(h)*3.8*z
    p.path([(x-dx,y+dy),(x+dx,y-dy)],p.K,1.75*z)
    p.path([(x-dx,y+dy),(x+dx,y-dy)],p.G,.94*z)
  for walk in [geo.SOUTH,geo.NORTH]:p.poly(U,[geo.strip(walk,10)],p.blue,.85*z,p.line)
  p.poly(U,[geo.PAVING],p.W,1.05*z,p.ink)
  self.patch(U,[geo.BAY],'loading',z)
  self.patch(U,[geo.ISLE],'garden',z)
  for x,y,r in [(-6,306,5),(4,315,5),(6,305,3),(-5,317,3.6)]:
   self.ring(*U((x,y)),r*F.s,p.ice,p.ocean,.55*z)
  positions=list(geo.poses())
  p.path([U(t[:2]) for t in positions],p.W,.96*z,None,[4*z,3*z])
  for u,v,d in [(-6.5,62,1),(6.5,62,-1),(-6.5,224,1),(6.5,224,-1)]:
   self.arrow(U((u,v-9*d)),U((u,v+7*d)),p.W,1.18*z,6*z)
  for i in (len(positions)//2-143,len(positions)//2+143):
   self.arrow(U(positions[i-12][:2]),U(positions[i][:2]),p.W,1.2*z,6*z)
  if study:
   # Sample the same rectangular body as the independent access check.
   for pos in positions[::22]:p.poly(U,[geo.extent(pos,8.5,13,29)],p.blue,.37)
   for pt in [(a,b) for a in [-4.25,4.25] for b in [-13,29]]:
    p.path([U(geo.body(pos,*pt)) for pos in positions],p.ice,.62)
  self.truck(U,(-6.5,92,0));self.truck(U,(19.5,102,pi),True)
  p.poly(U,[geo.CROSS],p.L,1.06*z,p.line)
  for j in range(-11,12,4):p.poly(U,[square(j-1,150,1.8,10)],p.L,0,p.L)
  self.primary(U,geo.WALK,z,False)
  for i in [19,48,85,110]:self.arrow(U(geo.WALK[i-1]),U(geo.WALK[i]),p.G,size=6.4*z,shaft=False)
  for q in [geo.SOUTH[0],geo.NORTH[-1]]:self.ring(*U(q),3*z,p.G,p.K,z)
 def street(self,F):
  p=self.p;U=axis(F);a=(-408,25);b=(373,25)
  p.poly(U,[square(-408,17,781,16)],p.line,.5,p.line)
  p.path([U(a),U(b)],p.L,1.0,None,[9,5])
  p.path([U((-408,33)),U((373,33))],p.W,.68)
 def exit_paths(self,F,records,z=1):
  p=self.p
  for r in records:
   pts=[F(t) for t in r['publicProposal']]
   p.path(pts,p.K,3.3*z);p.path(pts,p.ice,1.55*z,None,[1.45*z,2.8*z])
  for r in records:
   points=[F(t) for t in r['path']+[r['outside']]]
   p.path(points,p.K,4.4*z);p.path(points,p.W,1.95*z)
   self.arrow(points[-2],points[-1],p.K,size=10*z,shaft=False)
   self.arrow(points[-2],points[-1],p.W,size=8*z,shaft=False)
   self.ring(*points[0],2.25*z,p.K,p.W,.74*z)
  # Leaders keep the door center and the outward arrow visible even on the reduced plan.
  for r in records:
   x,y=F(r['target'])
   dx,dy={'N1':(22,-8),'N2':(17,-12),'N3':(24,4),'N4':(21,-11),
          'S1':(-21,-6),'S2':(21,-10),'S3':(-21,-9),'S4':(-22,11)}[r['id']]
   end=(x+dx*z,y+dy*z)
   p.path([(x,y),end],p.K,3*z);p.path([(x,y),end],p.G,1.15*z)
   self.ring(x,y,3.5*z,p.K,p.G,.9*z);self.badge(*end,r['id'],10.75*z)
 def build_layers(self,F,m,mode):
  p=self.p;n=m['name'];p.base(F,m)
  compact=mode=='site';z=max(1,F.s/2.55)
  for t in p.O[n]['features']:
   if t['id'] in ('vertical-void-lobby','linear-gallery-lobby','compressed-sequential-lobby'):
    p.poly(F,t['rings'],p.line,.35*z,p.ink if 'sequential' in t['id'] else p.ocean)
   if t['id']=='vertical-walls':
    self.patch(F,t['rings'],'steps',z)
    for bank in m['landscape']['terraces']:
     for ring in bank['rings']:p.path([F(v) for v in ring],p.L,.55*z,None,None,True)
   if t['id']=='room-within-volume':p.hatch(F,t['rings'],p.line,10,True)
  for r in m['regions']:
   if r['level']<2:self.patch(F,r['footprint'],'arrival' if r['id'] in ('N-07','S-02') else 'room',z)
  if m.get('arrival'):self.patch(F,m['arrival']['rings'],'arrival',z)
  p.ground_cut(F,m,overview=True,glass_only=compact)
  for r in p.O[n]['floors']:
   if r['level']<2:
    for k in ('service','reserve','core'):self.patch(F,r[k+'Rings'],k,z)
  self.patch(F,p.O[n]['suspended'],'above',z)
  for t in m['landscape']['beds']:
   if 'T' in t['id']:self.patch(F,t['rings'],'garden',z)
  for r in m['paths']:
   if r['kind']=='pedestrian':self.primary(F,[(x,z1) for x,y,z1 in r['points'] if y<10],z)
  for bank in m['landscape']['terraces']:self.primary(F,bank['walk'],z)
 def map(self,F,mode):
  p=self.p;U=axis(F);large=mode=='print';z=1.52 if large else 1
  if mode=='site':
   for k,c in [('water',p.ocean),('road',p.line),('city',p.L)]:
    for tri in p.site['triangles'].get(k,[]):p.poly(F,[tri],c,.25,c)
   p.poly(F,[p.site['parcel']],p.G,1,p.K)
  else:p.poly(F,[p.site['parcel']],p.line,.78,p.K)
  self.street(F)
  for m in p.M:
   if mode=='landscape':
    p.base(F,m);p.landscape(F,m)
    for r in m['landscape']['shade']:p.poly(F,r['plan'],p.G,.6,p.G)
    for s in p.read(m['name']+'-grade')['seating']:
     a,_,b=s['center'];sx,sy=F((a,b));p.area(sx-1.5,sy-1.5,3,3,p.W)
    for r in m['landscape']['ramps']:p.path([F((a,b)) for a,y,b in r['points']],p.ice,1.3,None,[3,2])
    for t in m['landscape']['terraces']:self.primary(F,t['walk'])
   else:self.build_layers(F,m,mode)
  self.court(F)
  if mode=='site':
   for v in p.V:p.poly(F,[v['outline']],p.G,1.28)
  if large:
   for m in p.M:
    for r in m['regions']:
     if r['level']>2:continue
     x,_,y=r['camera']['eye']
     if r['id'] in ('S-02','N-07'):continue
     names={'N-01':'RESEARCH','N-02':'TECHNOLOGY','N-03':'DESIGN','N-06':'RESEARCH','N-08':'SOFTWARE','N-09':'FINANCE','S-01':'FINANCE','S-03':'RESEARCH','S-04':'FABRICATION','S-05':'DESIGN'}
     dx,dy={'N-03':(24,3),'N-02':(-28,-6),'S-05':(15,2),'S-04':(0,8)}.get(r['id'],(0,0))
     p.label(*F((x+dy,y+dx)),r['id']+'   '+names[r['id']],p.W,12)
  if mode=='landscape':
   for m in p.M:
    for t in m['landscape']['terraces']:
     p.label(*F(t['walk'][len(t['walk'])//2]),'CROWN  +%.2f'%t['levels'][-1],p.G,10)
   tags=[((-300,183),'UPPER GARDEN'),((222,94),'UPPER GARDEN'),((-206,96),'SEATING'),((170,151),'SEATING')]
  else:
   tags=[((-198,145),'VOID LOBBY'),((210,118),'RECEPTION'),((220,199),'OPEN BELOW'),((-259,119),'OPEN STEPS'),((273,164),'GARDEN')]
   if mode=='print':tags+=[((-215,238),'SEQUENTIAL THRESHOLD'),((-118,283),'S-02   ARRIVAL'),]
  for pt,tag in tags:
   p.label(*U(pt),tag,p.W,12 if large else 9)
  self.exit_paths(F,[r for q in p.Q for r in q['routes']['records']],z)
  for u,tag in [(-269,'STREET   /   SOUTH'),(240,'STREET   /   NORTH')]:
   p.label(*U((u,25)),tag,p.L,13 if large else 9.7)
  if mode=='site':p.label(*U((230,402)),'BISCAYNE BAY',p.W,12)
  p.label(*U((0,311)),'TURN',p.G,12 if large else 9.6)
  # Label the drive along the actual axis.
  x,y=U((0,185 if large else 195));p.C.saveState();p.C.translate(x,p.H-y);p.C.rotate(90)
  p.C.setFont('B',13 if large else 8.6);p.C.setFillColor(p.col(p.W))
  p.C.drawCentredString(0,-3,'26 FT   /   FIRE + SERVICE' if large else '26 FT DRIVE')
  p.C.restoreState()
  if large:
   p.label(*U((-49,80)),'EXCHANGE COURT',p.G,15)
   p.path([U((22,85)),U((52,73))],p.W,.9);p.label(*U((61,73)),'SERVICE BAY',p.W,12)
   p.path([U((5,155)),U((48,133))],p.W,1.15)
   self.ring(*U((5,155)),3.2,p.W,p.K)
   p.label(*U((52,133)),'FLUSH CROSSING',p.G,12)
   p.label(*U((0,345)),'KEEP CLEAR',p.G,12)
 def overall(self,mode):
  p=self.p;is_site=mode=='site'
  p.head('One Herald Plaza    /    Shared exchange court' if is_site else 'Ground floor    /    Arrivals and fire exits',
    '03     /     SITE PLAN' if is_site else '05     /     COMPOSITE PLAN',
    'A planted walk connects the stepped fields across a flush crossing. The central drive returns to the street before the bay.' if is_site else 'Composite cuts through both buildings. Exit arrows run from sampled spaces to exterior landings. See sheets 10 and 11 for the route checks.')
  frame=[966,-2584,1426,-1700] if is_site else [1006,-2556,1382,-1732]
  F=p.fit(frame,40,137,1158,506,True)
  p.clip(40,134,1158,514);self.map(F,mode);p.C.restoreState()
  self.legend(1226,132)
  p.bar(40,655,1156)
  for x,title in [(43,'SOUTHERN CLUSTER'),(921,'NORTHERN CLUSTER')]:p.text(x,677,title,11,p.G,'B')
  p.text(1194,678,'N   →',13,p.G,'B',2)
  p.text(614,678,'EXCHANGE COURT    /    DRAWING OPTION',11,p.G,'B',1)
  p.text(43,703,'The 26 ft drive serves fire trucks and deliveries. The service bay sits beside the drive. Review the turn at the street.' if is_site else 'Fire trucks and service vehicles share the central drive. Dotted paths show proposed links beyond the tested landings.',12,p.W)
  p.text(43,725,'Gold frames locate the three studies. Gold crossbars mark proposed terrace connections. See the court supplement for vehicle movements.' if is_site else 'Cuts at +5.015 ft in the gallery and +5.45 ft elsewhere. Low projection at +2.62 ft. Gold crossbars mark proposed terrace connections.',11,p.L)
  p.text(1227,694,'EXIT REVIEW   /   10–11',11,p.G,'B')
  p.paragraph(1227,715,309,'Door symbols identify proposals. Confirm street access and independent escape routes.',11,p.L,14)
 def landscape_sheet(self):
  p=self.p;p.head('A terraced walk between the clusters','09     /     LANDSCAPE','Planted banks frame a continuous walk. The steps stop short of the flush crossing. The central drive stays clear for emergency vehicles.')
  F=p.fit([1008,-2540,1380,-1740],35,128,1508,448,True)
  p.clip(38,128,1508,448);self.map(F,'landscape');p.C.restoreState()
  for i,m in enumerate(p.M[::-1]):
   x=42+i*1032;p.bar(x,587,467);p.text(x,611,m['name']+'    /    Existing terraces',15,p.G,'B')
   for j,t in enumerate(m['landscape']['terraces']):
    p.text(x,635+20*j,t['id'].split('-')[1].title()+'    '+ '    /    '.join(f'{v:.2f}' for v in t['levels'])+' ft',11,p.W)
   p.paragraph(x,681,453,f"Exterior gallery garden   {m['landscape']['deck']['area']:,.0f} ft². White dots mark seats. Gold crossbars mark a proposed transition to the terrace walk. Verify riser heights and grades.",11.5,p.L)
  p.bar(558,587,456)
  p.note(558,611,456,'Exchange court    /    Proposed','Move the planted pocket away from the drive. Use its planting along the curved step edges. Keep the crossing flush and the service bay clear. Survey both end grades before setting risers or an accessible route.')
  for i,k in enumerate(['garden','walk','door']):
   self.sample(k,560+i*155,716,.86);p.text(604+i*155,720,['Planting','Walk','Fire exit'][i],10,p.W)
  p.text(1544,110,'N   →',13,p.G,'B',2)
 def master(self):
  p=self.p;p.start('Ground',44,22)
  p.area(0,0,p.A,p.H,p.K)
  p.text(52,72,'THE INTERFACE     /     GROUND FLOOR AND EXCHANGE COURT',31,p.W,'B')
  p.text(p.A-58,72,'1/20 inch = 1 foot     /     Print at 100%     /     North   →',21,p.G,'B',2)
  p.bar(55,91,p.A-110)
  F=p.fit([1000,-2570,1400,-1710],0,-32,p.A,p.H,True,3.6)
  p.clip(47,100,p.A-94,1276);self.map(F,'print');p.C.restoreState()
  self.legend(55,1388,True)
  p.text(55,1539,'Gallery cut +5.015 ft    /    Adjacent rooms +5.45 ft    /    Low projection +2.62 ft    /    Fire exit analysis on sheets 10 and 11.',14,p.L)
  p.text(1630,1539,'Gold crossbars mark proposed terrace transitions. Verify grades, street access and fire truck movements.',14,p.L)
  p.text(140,212,'SOUTHERN CLUSTER',17,p.G,'B')
  p.text(3004,212,'NORTHERN CLUSTER',17,p.G,'B',2)
  return F
 def study(self):
  p=self.p
  data=geo.validate(p.M,p.site['parcel'],[r for q in p.Q for r in q['routes']['records']])
  for k,v in data['sampling'].items():
   if any(v if isinstance(v,list) else [v]):raise ValueError(f'Court conflict {k}: {v}')
  for t in data['templates']:
   if t['offPavingSamples']:raise ValueError(t)
  Path('Exchange-court.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf8')
  p.start('Exchange-court')
  p.head('Exchange court    /    A walk across the drive','SUPPLEMENT     /     03  +  05  +  09',
    'Schematic plan option. Curved banks extend the stepped fields to a single level crossing. The vehicle route returns to the same street.')
  F=p.fit([1008,-2296,1380,-1956],42,135,596,572,True)
  U=axis(F)
  p.clip(42,135,596,572)
  p.poly(F,[p.site['parcel']],p.line,.7,p.K)
  self.street(F)
  for m in p.M:self.build_layers(F,m,'site')
  self.court(F)
  self.exit_paths(F,[r for q in p.Q for r in q['routes']['records'] if r['id'] in ('S3','S4','N4')])
  for pt,dst,caption in [((20,90),(90,64),'SERVICE BAY'),((-62,139),(-118,176),'SEAT STEPS'),((0,155),(81,118),'FLUSH CROSSING'),((-39,187),(-104,218),'PLANTED BANK'),((0,190),(-81,251),'26 FT DRIVE')]:
   a,b=U(pt),U(dst)
   p.path([a,b],p.K,2.5);p.path([a,b],p.W,1)
   self.ring(*a,2.6,p.W,p.K)
   p.label(*b,caption,p.W,10.6)
  for pt,caption in [((0,311),'RETURN'),((-69,25),'PUBLIC STREET'),((-142,80),'SOUTH'),((111,224),'NORTH')]:
   p.label(*U(pt),caption,p.G,11)
  p.C.restoreState()
  for i in range(2):p.area(51+i*25*F.s,725,25*F.s,5,p.G if i else p.W)
  p.text(139,731,'50 ft',11,p.L)
  p.text(621,731,'N    →',13,p.G,'B',2)
  self.sample('walk',222,726);p.text(272,730,'Pedestrian path',11,p.W)
  self.sample('tie',396,726);p.text(443,730,'Proposed street link',11,p.W)
  p.bar(672,135,870)
  p.text(673,163,'Truck movement    /    Enlarged return',19,p.G,'B')
  F2=p.fit([1222,-2192,1372,-2060],674,178,354,338,True)
  p.clip(674,208,354,308);self.court(F2,True);p.C.restoreState()
  W=axis(F2)
  for u,v,tag in [(0,311,'R 16 ft'),(46,247,'R 52 ft')]:p.label(*W((u,v)),tag,p.W,11)
  p.path([W((46,251)),W((36,273.5))],p.W,1)
  a,b=U((-13,190)),U((13,190))
  for x,y in [a,b]:p.path([(x,y-6),(x,y+6)],p.W,1.2)
  p.path([a,b],p.K,3.5);self.arrow(a,b,p.W,1,5);self.arrow(b,a,p.W,1,5,False)
  p.text(1050,201,'KEEP THE LOOP CLEAR',12,p.G,'B')
  p.paragraph(1050,224,468,'A 26 ft two-way drive widens to a 104 ft diameter turnaround. A planted island occupies the center. The dashed path follows the rear axle around a 33 ft radius.',13,p.W,17)
  p.bar(1050,286,474)
  for x,t in [(1050,'Vehicle template'),(1220,'Body in feet'),(1345,'Poses'),(1418,'Off paving')]:p.text(x,308,t,11.5,p.G,'B')
  for i,t in enumerate(data['templates']):
   for x,val in zip([1050,1220,1345,1418],[['Fire truck','Service vehicle'][i],f"{t['length']} × {t['width']}",f"{t['poses']:,}",f"{t['offPavingSamples']} samples"]):
    p.text(x,334+23*i,val,13,p.W)
  p.bar(1050,373,474)
  p.paragraph(1050,397,466,'Blue outlines trace selected fire truck positions. Aqua lines follow its four corners. Both rigid bodies follow the same path from the straight approach through the turn and back.',12.5,p.L,17)
  p.paragraph(1050,466,466,'The fire truck extends 29 ft forward and 13 ft behind its rear axle. The service vehicle extends 21 ft forward and 9 ft behind.',12.5,p.L,17)
  for x,title,body in [
   (673,'Across the court','The 10 ft walk widens at the flush crossing. Keep steps and seating outside the drive. Shift the garden pocket to the planted banks. Gold crossbars mark grade transitions to check on site.'),
   (966,'Service and emergency use','Set deliveries in a 13 × 48 ft bay with tapered ends. Keep the drive free of parked vehicles. Pause deliveries and manage pedestrian crossings during an emergency response.'),
   (1259,'Open review items','Verify the street turn and bay entry with local vehicles. Confirm fire access, overhead clearance, grades, loads, equipment deployment and drainage with the design team and fire department.')]:
   p.bar(x,536,272);p.text(x,565,title,15,p.G,'B')
   p.paragraph(x,591,268,body,12.8,p.W,17.2)
  p.text(673,732,'Plan study only. Fire department review is pending. The saved models retain the earlier court.',11.7,p.L)
  p.C.save()
