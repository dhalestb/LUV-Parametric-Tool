from scene6 import *
s1=stairs[0];s2=stairs[1]
from shapely.ops import substring
def trace(*pts):return LineString(pts)
def tail(p):return list(p.coords)[1:]
def branch(p,fwd):
 if fwd:return (*p.coords,)
 return (*p.coords[::-1],)
# Centreline widths 36 in, swept curves at bends. Door plane splits the last caps.
gnd=[trace(s1.base,*tail(paths[0])),trace(s2.base,*list(paths[1].coords)[2:])]
walkLift=trace((-12.52,.90),(-7,.90),(-7,-6.39),*list(paths[0].coords)[-2:])
mid=[trace((16.5,6.91),(33.15,6.91),s1.turn),trace((16.5,6.91),(-6.7,6.91),s2.turn)]
mlift=trace((-12.52,.90),(-4,.90),(-4,6.91),(16.5,6.91))
nodeA=(29.6,-12.4);nodeB=(-10,7.7)
baseA=trace(nodeA,(25.71,-12.4),s1.top)
baseB=trace(nodeB,(-10,5.76),s2.top)
link=trace(nodeA,(29.6,7.7),nodeB)
ulift=trace((-12.52,.90),(-10,.90),nodeB)
cases=[('F1 / S1',gnd[0]),('F2 / S2',gnd[1]),('ground lift',walkLift),('studio F1',mid[0]),('studio F2',mid[1]),('studio lift',mlift),('inspection F1',baseA),('inspection F2',baseB),('crossing',link),('upper lift',ulift)]
def array6():
 names=[];tri=[];n=[]
 for (nm,c),groups in C.items():
  if nm.startswith(('Detail','Occupants')):continue
  arr=np.vstack(groups)
  names.append(nm);tri.append(arr);n.extend([len(names)-1]*len(arr))
 return np.vstack(tri),names,np.array(n)
def get6(poly,lo,hi):
 x,z,x2,z2=poly.bounds
 m=((BB1>[x,lo,z])&(BB0<[x2,hi,z2])).all(1)
 for jj in np.unique(owner[m]):
  yield names[jj],TT[m&(owner==jj)]
def pitchcheck():
 for st in stairs:
  for nm,q,a,b0 in st.checks():
   q=q.buffer(-.19 if nm.startswith("P") else -.001,join_style=2) if nm.startswith("P")else q.intersection(box(-120,q.bounds[1]+.19,120,q.bounds[3]-.19));x,z,x2,z2=q.bounds;y1,y2=sorted([a*x+b0,a*x2+b0])
   for name,tri in get6(q,y1+.005,y2+H):
    if name.startswith(f'F{st.j+1} / ')and name.split(' / ')[-1]in ['rail','balusters','rest edge','fold','opening edge','risers']:continue
    v=tri.copy();v[:,:,1]-=v[:,:,0]*a+b0
    v=crop(v,[(1,.006,1),(1,H,-1),(0,x+.001,1),(0,x2-.001,-1),(2,z+.001,1),(2,z2-.001,-1)])
    if len(v):print(st.j,nm,name,'conflict',b(v))
def walkcheck():
 rows=[]
 for j,(nm,path)in enumerate(cases):
  obj=[floor,deck,upper6][j//3 if j<6 else 2]
  h=[G6,F,U6][j//3 if j<6 else 2]
  q=ribbon(path) if j in (3,4,6,7,8)else path.buffer(1.5,cap_style=2)
  if j<3:obj=proj(T[hit(*q.bounds,1.17,1.245)&np.isin(K,[0,495,499,135])],1.17,1.245)
  sv=q.difference(obj).area
  blocked={}
  for name,tr in get6(q,h+.012,h+H):
   clp=crop(tr,[(1,h+.012,1),(1,h+H,-1)])
   if not len(clp):continue
   ss=union(sh.buffer(sh.polygons(clp[:,:,[0,2]]),.001,quad_segs=1))
   ov=q.intersection(ss)
   if not ov.is_empty:blocked[name]=(round(ov.area,3),np.round(ov.bounds,2).tolist())
  print(nm,round(path.length,2),'unsupported',round(sv,3),blocked)
  rows.append(dict(name=nm,feet=path.length,uncovered=sv,hits=blocked))
 return rows
if __name__=='__main__':
 build6();complete()
 TT,names,owner=array6();BB1=TT.max(1);BB0=TT.min(1)
 pitchcheck()
 for n,gg,lo,hi in [('hoistway',inside.buffer(-.001),1.25,40.89),('lift G',lobby,1.23,8.0),('lift M',lobby,16.21,23),('lift U',lobby,30.69,37.4),('P2',deck,15.21,22.9),('new shaft',shaft.buffer(-.001),1.25,40.89)]:
  for name,q in get6(gg,lo,hi):
   if not name.startswith('Context'):continue
   y=proj(q,lo,hi).intersection(gg)
   if not y.is_empty and y.length>.02: print(n,name,round(y.area,4),np.round(y.bounds,2))
 results=walkcheck()
 (t6/'route.json').write_text(json.dumps(results,indent=1))
 for st in stairs:
  for q in [st.cut.intersection(ceil),st.hole.intersection(up),st.p[-1].intersection(under),st.hole.intersection(under)]:print(round(q.area,3),end=' ')
  print()
 for k in [0,1]:
  print('portal',k,b(clipdoor(T[K==k])[1]))
