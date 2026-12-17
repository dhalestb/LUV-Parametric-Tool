from audit6 import *
import heapq
def test6():
 import audit6 as az
 build6();complete()
 az.TT,az.names,az.owner=array6();az.BB1=az.TT.max(1);az.BB0=az.TT.min(1)
 for st in stairs:
  for n,q,a,b0 in st.checks():
   x,z,x2,z2=q.bounds;lo,hi=sorted([x*a+b0,x2*a+b0]);h=12.;pick=''
   for name,v in get6(q,lo+.015,hi+h):
    if name.startswith(f'F{st.j+1} / ')and name.split(' / ')[-1]in ['rail','balusters','rest edge','fold','opening edge','risers','tie']:continue
    if name=='Studio / edge' or (n=='P0' and name.endswith('carriage')):continue
    v=v.copy();v[:,:,1]-=v[:,:,0]*a+b0
    v=crop(v,[(1,.01,1),(1,h,-1),(0,x+.001,1),(0,x2-.001,-1),(2,z+.001,1),(2,z2-.001,-1)])
    if len(v):h=v[:,:,1].min();pick=name
   print(st.j,n,round(h,3),pick)
  print('ceiling',st.hole.intersection(slab).area,'p4',st.p[4].difference(upper6).area)
  print('clash 13',Return(st.j,13).p[4].intersection(data(30)[1]).area)
  print('work',sum(h.intersection(work).area for h,y in st.t[1]),st.p[2].intersection(work).area)
  print('pier',[(gg.distance(use),gg.distance(routes)) for gg in [sq(st.p[1].centroid.x,h,.46,.46)for h in (st.p[1].bounds[1]+.28,st.p[1].bounds[3]-.28)]])
  print('transit',climb(st,False),climb(st,True))
 print('move',min(h.distance(use)for h in cols6),min(h.distance(routes)for h in cols6))
 print('area',patch.area,deck.area,deck.intersection(work).area,union([v.cut for v in stairs]).intersection(ceil).area,holes.intersection(up).area)
 print('world', [min(world(q)[1]for q in deck.exterior.coords),max(world(q)[1] for q in deck.exterior.coords)])
 print('supports',[(round(x,2),round(z,2),round(q.distance(use),2),round(q.distance(routes),2)) for (x,z),q in zip(posts6,cols6)])
 for j,pt in enumerate(pulled):
  print(j,pt.distance(ribbon(mid[0]).union(ribbon(mid[1]))),pt.difference(deck).area)
 print('stair',stairs[0].h)
 bbox=box(-39,-32,75,20);vv=[]
 for name,q in get6(bbox,U6+.012,U6+H):
  if name.startswith(('Hold',)) or ' Person ' in name:continue
  a=vw.crop(q,[(1,U6+.012,1),(1,U6+H,-1),(0,-39,1),(0,75,-1),(2,-32,1),(2,20,-1)])
  if not len(a):continue
  v=union(sh.buffer(sh.polygons(a[:,:,[0,2]]),.002,quad_segs=1))
  vv.append(v)
 obstacles=union(vv)
 (t6/'obstacle.pkl').write_bytes(pickle.dumps(obstacles))
def climb(st,full):
 lengths=[math.hypot((n-1)*pitch,st.h[i+1]-st.h[i])for i,n in enumerate(st.count)]
 return sum(lengths[:4 if full else 2])+3.8+math.hypot(3.8,st.rows[0][1]-st.rows[1][1])+(7.6+2*(st.rows[2][1]-st.rows[1][1]) if full else 0)
def checkgrid():
 obstacles=pickle.loads((t6/'obstacle.pkl').read_bytes())
 valid=upper6.difference(obstacles).buffer(-1.501,quad_segs=24)
 sh.prepare(valid)
 # Quarter-foot graph with continuously checked simplified segments
 x=np.arange(-40,76,.25);z=np.arange(-33,21,.25)
 ok=sh.contains_xy(valid,x[None,:],z[:,None])
 graph={}
 def walk(start,end):
  start,end=tuple(start),tuple(end)
  def xy(q):return (x[q[0]],z[q[1]])
  def nn(p):
   if not valid.contains(Point(p)):return None
   ds=np.hypot(x[None,:]-p[0],z[:,None]-p[1]);ds[~ok]=1e4
   a,b=np.unravel_index(ds.argmin(),ds.shape)
   return b,a
  a,b=nn(start),nn(end)
  if a is None or b is None:return None
  dist={a:0};par={a:None};que=[(0,a)]
  while que:
   _,k=heapq.heappop(que)
   if k==b:break
   for dx,dz in [(1,0),(0,1),(-1,0),(0,-1),(-1,1),(-1,-1),(1,1),(1,-1)]:
    l=(k[0]+dx,k[1]+dz);d=dist[k]+math.hypot(dx,dz)
    if not ok[l[1],l[0]] or d>=dist.get(l,1e5):continue
    dist[l]=d;par[l]=k;heapq.heappush(que,(d+math.dist(l,b),l))
  if b not in par:return None
  rev=[end];k=b
  while k is not None:rev.append(xy(k));k=par[k]
  rev.append(start)
  path=[start]
  while len(rev)>1:
   i=next((ii for ii,p in enumerate(rev[:-1])if valid.covers(trace(path[-1],p))),None)
   if i is None:return None
   path.append(rev[i]);rev=rev[:i+1]
  q=LineString(path)
  if ribbon(q).intersects(obstacles) or ribbon(q).difference(upper6).area>1e-4: return None
  return q
 for j,v in enumerate(u['upper']):
  pt=X(v['origin'])
  graph[j]=[walk(pt,a.top) for a in stairs]
  print(j,np.round(pt,2),[round(h.length,2)if h else None for h in graph[j]])
 (t6/'walks.pkl').write_bytes(pickle.dumps(graph))
if __name__=='__main__':
 if 'only' not in sys.argv:test6()
 checkgrid()
