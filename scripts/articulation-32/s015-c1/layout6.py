from cmodel import *
from map6 import data
def sq(x,z,w,d):return box(x-w/2,z-d/2,x+w/2,z+d/2)
def line6(*a):return LineString(a)
def ribbon(p):return p.buffer(1.5,quad_segs=24)
G6=1.215;U6=30.683;pitch=.93;wid=3.8
rises=[(F-G6)/27,(U6-F)/26]
class Return:
 def __init__(self,j,n=17):
  self.j=j;self.n=n
  x,z,w,k=[(31.25,-8.06,-4.10,-9.47),(-8.6,5.76,9.67,5.76)][j]
  self.h=[G6,G6+rises[0]*14,F,F+rises[1]*n,U6]
  self.count=[14,13,n,26-n]
  self.rows=[(x-25*pitch-wid,k,1),(x-12*pitch,z,1),(x,w,-1),(x-(n-1)*pitch,z,1)]
  self.p=[];self.r=[];self.t=[];self.a=[]
  for i,(a,z0,d) in enumerate(self.rows):
   L=self.count[i]-1;dh=rises[i//2]
   e=a+d*pitch*L
   self.r.append(box(min(a,e),z0-1.9,max(a,e),z0+1.9))
   self.t.append([(sq(a+(l+.5)*pitch*d,z0,pitch,wid),self.h[i]+(l+1)*dh)for l in range(L)])
   self.a.append((d*dh/pitch,self.h[i]+dh-a*d*dh/pitch))
   if not i:self.p.append(sq(a-1.9,k,wid,wid))
   lo,hi=[(k,z),(z,w),(z,w),(z,z)][i]
   self.p.append(box(min(e,e+wid*d),lo-1.9,max(e,e+wid*d),hi+1.9))
  self.cut=union([self.r[2].intersection(box(-100,-50,x-2.0,40)),self.r[3],self.p[3]]).buffer(.09,join_style=2)
  a=self.p[4].bounds[0]
  self.hole=box(self.p[3].bounds[0]-.055,z-1.955,a,w+1.955)
  self.head=union([self.r[2].intersection(box(-100,-50,x-9.95,40)),self.r[3],self.p[3]])
  self.top=(a+1.9,z);self.base=(self.rows[0][0]-1.9,k);self.turn=(x+1.9,z)
  self.band=union(self.p+self.r)
 def checks(self):
  for i,q in enumerate(self.p):yield 'P'+str(i),q,0,self.h[i]
  for i,q in enumerate(self.r):yield 'R'+str(i+1),q,*self.a[i]
stairs=[Return(j)for j in (0,1)]
shaft=box(-18.72,-1.90,-12.52,3.70)
inside=box(-18.49,-1.75,-12.75,3.55)
door6=box(-12.81,-.85,-12.48,2.65)
liftwall=shaft.difference(inside.union(door6))
lobby=box(-12.52,-1.60,-7.52,3.4)
car=sq(-15.56,.90,5,5)
deck=union([room,box(-12.52,-2.30,-1.2,3.86),box(-7.2,3.8,-1.2,5),box(31.25,-2.2,35.5,5),*[a.p[2]for a in stairs]]).buffer(.0001,join_style=2).buffer(-.0001,join_style=2)
ceiling6=ceil.difference(union([a.cut for a in stairs]+[shaft]))
holes=union([a.hole for a in stairs])
cap=union([box(4.24,-10.35,35,-1.69),box(-37.6,3.5,-6.6,12.1),box(-19.15,-3.15,-12.2,4.2)])
patch=cap.difference(under).difference(holes.union(shaft))
via=box(-7,6.11,7,9.29)
gate=box(2.25,5.96,4.6,9.45)
upper6=union([up,cap,via,box(-13,-2.36,-7,3.8),box(-12.5,2, -5,9.29)]).difference(holes.union(shaft))
desks=[sq(x,12,2.8,6.4)for x in [9,24]]
sit6=[(x+2.42*d,z,d)for x in [9,24] for d in [-1,1]for z in [10.4,13.6]]
occupied=[sq(x,z,1.48,1.48)for x,z,d in sit6]
pulled=[sq(x+.75*d,z,2.98,1.48)for x,z,d in sit6]
posts6=[(-11,-2.12)]+pillars[1:]+[(32.04,-3.05),(35.05,2.55)]
cols6=[sq(x,z,.56,.56) for x,z in posts6]
bars6=[(posts6[0],posts6[1])]+beams[1:9]+beams[14:]+[((33.6,5.5),(32.04,-3.05)),((35.05,2.55),(34.56,-3.05)),((32.04,-3.05),(34.56,-3.05)),((32.04,-3.05),(31.75,-9.65)),((34.56,-3.05),(34.56,-9.65)),((31.75,-9.65),(34.56,-9.65)),((-8.1,4.47),(-5,4.47)),((-8.1,10.8),(-5,10.8))]
guards6=[[(31.25,-9.82),(34.91,-9.82),(34.91,-2.11),(35.37,-2.11),(35.37,16.52),(1.13,16.52),(1.13,14.67),(-7.07,14.67),(-7.07,11.44),(-8.6,11.44)],[(31.25,-2.33),(31.38,-2.33),(31.38,5.03),(-1.33,5.03),(-1.33,-2.17),(-12.52,-2.17)],[(-12.52,3.73),(-8.6,3.73)]]
def replace6(k,q):
 if k in [200,201,202]:
  m=(q[:,:,2].mean(1)>-10.5)&(q[:,:,0].mean(1)>22)&(q[:,:,0].mean(1)<31)
  q[m]+=np.array([10.2,0,8.1])
 if k in [141,204,205,206]:
  m=(q[:,:,0].mean(1)>-16)&(q[:,:,2].mean(1)<5)
  q[m]+=np.array([-17,0,.56])
 return q
if __name__=='__main__':
 print('shaft',under.intersection(shaft).area, 'gaps',lobby.difference(floor).area,lobby.difference(upper6).area)
 for a in stairs:
  for nm,q in [('foot',a.p[0]),('R1',a.r[0]),('P1',a.p[1]),('R2',a.r[1]),('P2',a.p[2]),('slot',a.hole)]:
   print(nm,np.round(q.bounds,2),'work/use',round(q.intersection(work).area,3),round(q.intersection(use).area,3),'shaft',round(q.distance(shaft),2),'slab',round(q.intersection(under).area,3))
  print('top',a.top,'base',a.base)
 print('post',[(n,round(q.distance(use),2),round(q.distance(routes),2))for n,q in enumerate(cols6)])
 for k in [0,1,5,7,188]:
  for j,z in enumerate(stairs):
   print(k,j,round(z.hole.intersection(data(30)[k]).area,3) if k in data(30)else '', round(z.band.intersection(data(16)[k]).area,3)if k in data(16)else'')
 print('mid',deck.area,deck.intersection(shaft).area,'use',work.bounds)
