from core4 import *
import math
from collections import defaultdict
WID=3.8;H=80/12
Fq=[14,13,13,13]
versions={'A':[(27.55,.95),(27.55,.95)],'B':[(23.85,.95),(25.25,.95)],'C':[(23.85,.92),(25.25,.95)]}
def scheme(j,tag='C'):
 bend,r=versions[tag][j];u=bend-25*r-3.8;v=bend-24*r-3.8
 # x interval, z centre, approach direction, start, end, pitch, first riser (one-based)
 rows=[(u,0,1),(bend-12*r,0,1),(bend,4,-1),(bend-12*r-3.8,4,-1)]
 pads=[(u-3.8,u,-1.9,1.9),(u+13*r,u+13*r+3.8,-1.9,1.9),(bend,bend+3.8,-1.9,5.9),(v+12*r,v+12*r+3.8,2.1,5.9),(v-3.8,v,2.1,5.9)]
 return rows,pads,r
def planes(j,tag='C'):
 rows,pads,r=scheme(j,tag)
 for k,(u,z,sign)in enumerate(rows):
  d=Fq[k];rise=(levels[k+1]-levels[k])/d
  end=u+(d-1)*sign*r
  yield 'R'+str(k+1),R4(j,min(end,u-sign*r),z-1.9,max(end,u-sign*r),z+1.9),np.array([sign*rise/r,levels[k]+rise-sign*u*rise/r])
 for k,(u,v,z,w)in enumerate(pads):yield 'P'+str(k),R4(j,u,z,v,w),np.array([0,levels[k]])
def steps(j,tag='C'):
 rows,pads,r=scheme(j,tag)
 for k,(u,z,sign)in enumerate(rows):
  for m0 in range(Fq[k]-1):
   a=u+m0*sign*r;b0=a+sign*r
   elev=levels[k]+(m0+1)*(levels[k+1]-levels[k])/Fq[k]
   yield sum(Fq[:k])+m0+1, R4(j,min(a,b0),z-1.9,max(a,b0),z+1.9),elev
def pads4(j,tag='C'):return [R4(j,*[u,z,v,w])for u,v,z,w in scheme(j,tag)[1]]
def core(j,tag='C'):return union([q for k,q,y in steps(j,tag)]+pads4(j,tag))
def unique_deck(tag='C'):
 p=pads4(0,tag)[2];q=pads4(1,tag)[2]
 return union([room,bridge,side,gap,p,q]).buffer(.001).buffer(-.001)
newdeck=unique_deck()
# Keep studio edges & side shaft wall. Soft furnishings move inward for the chair trial.
tz4=11.46
chairs=[(x+k,tz4+z*2.42,z)for x in tableXs for k in [-1.98,1.98]for z in [-1,1]]
oldIDs=np.zeros(len(T),bool)
for n,ids in g.meta['parts'].items():
 if n.startswith('linear-edge-gallery/') or n.endswith('hanger 242'):oldIDs[ids]=True
oldIDs |= (K>=454)&(K<=461)
# support, column and light check prisms
h242=translate(rod,*vrod)
extra=[('post',c,1.215,15.197) for c in columns]+[('beam',beamshape(a,b),14.01,15.197)for a,b in beams]+[('hanger',h242,10.58,24.99)]
def shg(p):
 return [m for m in sh.get_parts(p) if m.area>1e-7]
def flatbox(shape,y1,y2):
 ans=[]
 for hh in shg(shape):
  for p,q in zip(hh.exterior.coords,list(hh.exterior.coords)[1:]):
   x,y=p;xx,yy=q;P=[[x,y1,y],[xx,y1,yy],[xx,y2,yy],[x,y2,y]]
   ans.extend([[P[0],P[1],P[2]],[P[2],P[3],P[0]]])
  for m in sh.get_parts(sh.constrained_delaunay_triangles(hh)):
   for y in (y1,y2):ans.append([[k,y,l]for k,l in list(m.exterior.coords)[:3]])
 return np.asarray(ans)
def zone(j,tags):
 return union([q for name,q,plane in planes(j)if name in tags])
def lane(j):
 rows,pads,r=scheme(j);m=pads[2][0]+1.9
 return np.array([coords(j,xx,zz) for xx,zz in [(pads[0][0]+1.9,0),(m,0),(m,4),(pads[-1][0]+1.9,4)]])
def trial_walk(j):
 u0,u1,u2,u3=lane(j)
 if j==0:return LineString([u1,u2,(32.78,-2.12),(33.21,.02),(33.21,6.64)])
 return LineString([u1,(u1[0],6.64)])
def self_check():
 print('area',newdeck.area,newdeck.difference(union(land)).area,'deck diff',newdeck.symmetric_difference(deckAll).area)
 for j in range(2):
  print('lane',j,lane(j))
  for tag in versions:
   c=core(j,tag);pp=pads4(j,tag);foot=pp[0];top=pp[-1]
   print(tag,'foot',[(k,round(x.area,3))for k,x in obs(foot,1.25,7.855,excl).items()],'top',[(k,round(x.area,3))for k,x in obs(top,30.71,37.32,excl).items()],'added over bench',round(pp[2].intersection(work).difference(rng(j,False).union(land[j])).area,4),'pad',pp[2].bounds,'hanger',round(pp[2].distance(h242),3))
  print('test passage',trial_walk(j).buffer(1.5).difference(newdeck).area,'new step support',[(i0,round(a0.intersection(floor).area,2)) for i0,a0 in enumerate(pads4(j))])
  print('profiles',[np.round(unmap(j,ppp).bounds,2)for ppp in pads4(j)])
if __name__=='__main__':self_check()

guards4=[[(30.675,-9.77)]+guards[0][1:-1]+[(-9.67,11.46)],[(30.675,-2.23)]+guards[1][1:],guards[2][:-1]+[(-9.66,3.93)]]
