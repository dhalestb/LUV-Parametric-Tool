"""One Herald Plaza, schematic court option in the original site frame.
(u,v) are feet north and east of (X=1000,Z=-2126). No mesh or source writes.
"""
from math import sin,cos,pi,acos,sqrt,hypot,ceil,atan2,dist
import json
from pathlib import Path

def world(p):return (p[1]+1000,p[0]-2126)
def local(p):return (p[1]+2126,p[0]-1000)
def circle(a,b,r,n=84):return [(a+r*cos(i*2*pi/n),b+r*sin(i*2*pi/n)) for i in range(n)]
def bez(a,b,c,d,n=32):
 return [tuple((1-t)**3*i+3*(1-t)**2*t*j+3*(1-t)*t*t*k+t**3*l for i,j,k,l in zip(a,b,c,d)) for t in (v/n for v in range(n+1))]
def within(p,ring):
 x,y=p
 return sum((a[1]>y)!=(b[1]>y) and x<a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]) for a,b in zip(ring,ring[1:]+ring[:1]))%2==1
def strip(pts,width):
 def offset(i,d):
  a,b=pts[max(0,i-1)],pts[min(len(pts)-1,i+1)]
  k=d/max(.000001,dist(a,b))
  return (pts[i][0]+k*(b[1]-a[1]),pts[i][1]-k*(b[0]-a[0]))
 return [offset(i,width/2) for i in range(len(pts))]+[offset(i,-width/2) for i in reversed(range(len(pts)))]
CENTER=311
PAVED=52
ISLAND=16
HALF=13
RADIUS=33
LANE=6.5
ANGLE=acos((RADIUS+LANE)/(2*RADIUS))
TANGENT=CENTER-2*RADIUS*sin(ANGLE)
# Fixed radii and flared throat in feet. Split out the center island from the paving.
join=270
phi=acos((CENTER-join)/PAVED)
arc=[(-PAVED*sin(t),CENTER-PAVED*cos(t)) for t in [phi+(2*pi-2*phi)*i/164 for i in range(165)]]
PAVING=[(-20,25),(-HALF,45),(-HALF,242)]+arc+[(HALF,242),(HALF,45),(20,25)]
BAY=[(HALF,55),(26,72),(26,120),(HALF,137)]
ISLE=circle(0,CENTER,ISLAND)
def poses():
 # Rear-axle tangent path. The exit follows the opposite side of the same drive.
 n=ceil((TANGENT-41)*2)
 for i in range(n):yield -LANE,41+(TANGENT-41)*i/n,0.
 for u,v,a,b,sign in [(-RADIUS-LANE,TANGENT,0,-ANGLE,-1),(0,CENTER,-ANGLE,pi+ANGLE,1),(RADIUS+LANE,TANGENT,pi+ANGLE,pi,-1)]:
  m=ceil(abs(b-a)*180/pi*2)
  for j in range(m):
   h=a+(b-a)*j/m
   yield u-sign*RADIUS*cos(h),v+sign*RADIUS*sin(h),h
 for i in range(n+1):yield LANE,TANGENT-(TANGENT-56)*i/n,pi
def body(p,side,forward):
 u,v,h=p
 return (u+side*cos(h)+forward*sin(h),v-side*sin(h)+forward*cos(h))
def extent(p,width,rear,front):
 return [body(p,i,j) for i,j in [(-width/2,-rear),(width/2,-rear),(width/2,front),(-width/2,front)]]
# Shared spine connects the surveyed edges of the two stepped fields. Grade ties remain proposed.
SOUTH=bez((-128.2,96.6),(-108,91),(-110,122),(-87,144))+bez((-87,144),(-62,171),(-45,155),(-22,155))[1:]
NORTH=bez((22,155),(47,155),(35,180),(49,199))+bez((49,199),(54,206),(60,209),(63.2,219.3))[1:]
WALK=SOUTH+[(22,155)]+NORTH[1:]
CROSS=[(-13,149),(-13,161),(13,161),(13,149)]
# New contour banks. Each row consists of cubic control points, ridge depth, and number of steps.
BANKS=[
 ((-86,124),(-72,152),(-57,149),(-29,148),-24,4),
 ((-103,146),(-86,173),(-62,165),(-29,162),20,4),
 ((-86,182),(-59,193),(-38,183),(-29,175),23,3),
 ((-75,211),(-58,201),(-39,226),(-29,213),20,3),
 ((36,145),(53,144),(39,183),(78,192),-29,4),
 ((31,169),(36,199),(51,213),(52,231),10,3),
 ((47,108),(70,105),(61,141),(88,151),-19,3),
]
def ridge(spec,i):
 a,b,c,d,depth,count=spec
 # A raised planted lens between receding tiers, on one side of a flowing curve.
 base=bez(a,b,c,d,48);out=[]
 for j,(x,y) in enumerate(base):
  t=j/48
  delta=depth*i/count*(sin(pi*t)**.82)
  if a==(31,169):out.append((x-delta,y))
  elif a[0]>0:out.append((x-delta*.74,y+delta*.67))
  else:out.append((x,y+delta))
 return out
def banks():
 for s in BANKS:
  edges=[ridge(s,i) for i in range(s[-1]+1)]
  yield edges[0]+edges[-1][::-1],edges
# At-grade concept ties are separate from the measured door-to-landing legs.
N_LINK=[(59,321),(59,291),(47,275),(38,266),(30,255),(22,241),(22,155),(34,137),(34,69),(36,30)]
S_LINK=[(-56,290),(-45,274),(-35,265),(-22,244),(-22,155),(-22,58),(-29,30)]
LINKS={
 'N3':[(220,342),(81,342)]+N_LINK,
 'N4':[(66,316)]+N_LINK[1:],
 'S3':[(-100,109),(-96,81),(-75,46),(-75,30)],
 'S4':S_LINK,
}
def proposals():return {n:[world(p) for p in ps] for n,ps in LINKS.items()}

def transitions(models):
 # Connect to the model's existing crown endpoints. No inferred elevations between the two datums.
 for m in models:
  north=m['name']=='Northern'
  t=next(t for t in m['landscape']['terraces'] if t['id'].endswith('intermediate-T4' if north else 'street-T4'))
  if north:yield bez(NORTH[-1],(76,216),(91,209),local(t['walk'][-1]))
  else:yield bez(local(t['walk'][0]),(-169,97),(-151,93),SOUTH[0])

def validate(models,parcel,records=()):
 footprints=[[local(p) for p in m['polygon']] for m in models]
 site=[local(p) for p in parcel]
 def points(r):
  for a,b in zip(r,r[1:]+r[:1]):
   n=max(1,ceil(dist(a,b)*2))
   for j in range(n):yield tuple(x+(y-x)*j/n for x,y in zip(a,b))
 def inside_drive(u,v):
  if v<25:return False
  if v<=45:return abs(u)<=20-(v-25)*7/20
  if v<join:return abs(u)<=HALF+max(0,v-242)*(abs(arc[0][0])-HALF)/(join-242)
  return ISLAND<=hypot(u,v-CENTER)<=PAVED
 results=[]
 for name,width,rear,front in [('Illustrative fire apparatus',8.5,13,29),('Illustrative service vehicle',8.5,9,21)]:
  failed=0;low=1000;high=0
  for count,p in enumerate(poses(),1):
   for j in range(43):
    for side in (-width/2,width/2):
     x,y=body(p,side,-rear+(front+rear)*j/42)
     failed+=int(not inside_drive(x,y))
     if y>=join:low=min(low,hypot(x,y-CENTER));high=max(high,hypot(x,y-CENTER))
   for side in range(-4,5):
    for d in (-rear,front):failed+=int(not inside_drive(*body(p,side,d)))
  results.append(dict(template=name,width=width,length=front+rear,rearOverhang=rear,frontExtent=front,poses=count,offPavingSamples=failed,returnRadiusRange=[round(low,2),round(high,2)]))
 patches=list(banks());walkway=strip(WALK,10)
 def overlap(r):return sum(any(within(pt,f) for f in footprints) for pt in points(r))
 counts=dict(pavingInsideBuildings=overlap(PAVING)+overlap(BAY),
             pavingOutsideParcelBeyondApron=sum(not within(pt,site) for pt in points(PAVING) if pt[1]>=45),
             bankInsideBuildings=[overlap(r) for r,_ in patches],
             bankInsidePaving=[sum(inside_drive(*pt) or within(pt,BAY) for pt in points(r)) for r,_ in patches],
             bankOnWalk=[sum(within(pt,walkway) for pt in points(r)) for r,_ in patches],
             bankOnExit=[sum(within(pt,r) for guide in LINKS.values() for pt in points(strip(guide,5))) for r,_ in patches])
 paths={r['id']:list(map(local,r['publicProposal'])) for r in records}
 def hits(pt):
  return inside_drive(*pt) or within(pt,BAY) or any(within(pt,b) for b in footprints)
 counts['exitLinksOnDriveBayOrBuilding']=[sum(hits(pt) for a,b in zip(line,line[1:]) for pt in bez(a,a,b,b,ceil(dist(a,b)*2))) for line in paths.values()]
 return dict(gradeTransitions=[list(map(world,line)) for line in transitions(models)],exitLinks={k:list(map(world,v)) for k,v in paths.items()},kind='2D design option. No changes to the approved models.',units='feet',worldTransform='X = v + 1000, Z = u - 2126',pavingWidth=2*HALF,pavingRadius=PAVED,islandRadius=ISLAND,axleRadius=RADIUS,
             templates=results,sampling=counts,paving=list(map(world,PAVING)),serviceBay=list(map(world,BAY)),island=list(map(world,ISLE)),pedestrianPath=list(map(world,WALK)),planting=[list(map(world,r)) for r,_ in patches],
             limitations='Sampled rigid rectangular bodies from the straight entry to the return. No street turn, bay maneuver, actual fleet, aerial deployment, curb, grade, overhead, bearing, drainage, crossing or code approval.')
if __name__=='__main__':
 folder=Path(__file__).resolve().parents[2]/'public/architectural-articulation/production-3.1/v1'
 def load(name):return json.loads((folder/(name+'.json')).read_text(encoding='utf8'))
 v=validate([load(n) for n in ['Northern','Southern']],load('Context')['parcel'])
 print(v['templates'],v['sampling'])
