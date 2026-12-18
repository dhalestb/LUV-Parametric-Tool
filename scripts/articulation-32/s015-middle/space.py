from base import *
from shapely.affinity import affine_transform
def xform(p):return affine_transform(p,[*A[0,::2],*A[2,::2],*X([0,0])])
def flat(ids,y,tol=.001):
 q=T[np.isin(K,ids)&(np.abs(T[:,:,1]-y).max(1)<tol)]
 return union(sh.set_precision(sh.polygons(q[:,:,[0,2]]),.0001))
def clip(q,k,h,sign):
 ans=[]
 for x,y in zip(q,q[1:]+q[:1]):
  a,b=(x[k]-h)*sign,(y[k]-h)*sign
  if a>=0:ans.append(x)
  if a*b<0:ans.append(x+(y-x)*a/(a-b))
 return ans
def proj(q,y1,y2):
 s=[]
 for xx in q:
  pts=clip(clip(list(xx),1,y1,1),1,y2,-1)
  if len(pts)>=2:s.append(sh.MultiPoint(np.array(pts)[:,::2]).convex_hull)
 return union(s)
def obs(shape,h1,h2,skip=()):
 m=hit(*shape.bounds,h1,h2)&~np.isin(K,skip);ans={}
 for k in np.unique(K[m]):
  p=proj(T[m&(K==k)],h1,h2).intersection(shape)
  if not p.is_empty:ans[int(k)]=p
 return ans
floor=flat(135,1.215);ceil=flat(136,24.985);up=flat([139,141],30.683);slab=flat(0,30.653);under=flat(0,30.122,.002)
main=box(-7.2,3.25,37.3,17.25)
turn=box(34.475,-9.9,37.3,3.25).union(box(32.075,-2.10,34.475,3.25))
lobby=box(-12.15,-2.5,-1.2,3.25)
seam=box(-7.265,3.808,-7.20,11.608)
full=union([main,lobby,turn,seam])
land=[hull(h['switchback landing'])for h in stairs]
def sols(p):return [q for q in sh.get_parts(p) if q.area>.002]
if __name__=='__main__':
 import pickle
 bays=pickle.loads((g.t/"views0.pickle").read_bytes())[6]
 for k,h in bays.items():
  if not k.startswith('S-04'):continue
  print(k[14:],np.round(X(h['A']),1),*[round(xform(h[j]).intersection(full).area,2) for j in ['work','rack','front','rear']])
 for k,p in [('floor',floor),('ceil',ceil),('up',up),('slab',slab),('under',under),('full',full)]:print(k,p.area,full.intersection(p).area)
 print('obstacles',[(k,d.bounds)for k,d in obs(full.buffer(-.002),15.198,23.20).items()])
 print('gap',land[1].wkt,land[1].difference(full).area,land[1].area)
 for r0 in rd(g.v/'b1/Floors.json'):
  if r0['name']=='Southern':print(list(r0.values())[:11])
 print('lifts',[(k,b(T[K==k])) for k in range(len(M))if 'lift' in M[k]['name'].lower()and (hit(-20,-4,-10,9,0,40)&(K==k)).any()])
 for j,h in enumerate(stairs):
  x=land[j];print('landing',j,x.bounds)
  for nm in ['upper arrival landing','switchback tread 42','switchback tread 43','switchback tread 52']:
   y=hull(h[nm]);print(nm,*[round(y.intersection(p).area,3)for p in [ceil,up,slab]],y.area)
 print('origins',[(e['origin'],e['gap']) for e in u['upper']])
 print('cart',X([1244.27,-2457.6]))
