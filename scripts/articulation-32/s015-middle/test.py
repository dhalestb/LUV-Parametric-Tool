from trial import *
from collections import Counter
ground={int(k):sh.from_wkt(q)for k,q in rd(t/'ground.json').items()}
pillars=[(-11,-1.5),(-3.,3.8),(-6.8,13.55),(1.,6.),(9.,15.7),(17.,5.5),(25.,15.7),(33.6,5.5),(34.5,15.7)]
columns=[box(x-.28,z-.28,x+.28,z+.28) for x,z in pillars]
beams=[((-11,-1.5),(-3,3.8)),((-7.8,0),(-6.8,13.55)),((-7.8,3.95),(-2,3.95)),((-6.8,13.55),(1.,6.)),((-3,3.8),(1,6)),((1,6),(34.7,5.4)),((1,15.7),(34.5,15.7)),((-6.8,13.55),(1.3,15.7)),((33.6,5.5),(34.5,15.7)),((33.6,5.5),(32.98,-9.5)),((32.,-8.3),(34.2,-8.3)),((32.,-3.1),(34.2,-3.1)),((-9.25,5.0),(-6.5,5.0)),((-9.25,10.3),(-6.5,10.3))]
beams+=[((x,5.52),(x,15.7))for x in (1.35,5,9,13,17,21,25,29)]
def beamshape(a,b):return LineString([a,b]).buffer(.18,cap_style=2)
# Project upper obstructions along full tread surfaces without assuming a single headroom at the centre.
excl=[7,8,*range(454,462)]
def scan(q,x,z,d):
 y=q[:,1]
 m=(lo[:,0]<=x.max())&(hi[:,0]>=x.min())&(lo[:,2]<=z.max())&(hi[:,2]>=z.min())&(hi[:,1]>y.min()+.001)&(lo[:,1]<y.max()+9)&~np.isin(K,excl)
 hits=[]
 for k in np.unique(K[m]):
  p=T[m&(K==k)]
  val=np.full(len(x),100.)
  for aa,bb,cc in p:
   v=bb-aa;w=cc-aa;det=v[0]*w[2]-v[2]*w[0]
   if abs(det)<1e-10:continue
   b1=((x-aa[0])*w[2]-(z-aa[2])*w[0])/det;b2=((z-aa[2])*v[0]-(x-aa[0])*v[2])/det
   gap=aa[1]+v[1]*b1+w[1]*b2-y
   val=np.minimum(val,np.where((b1>=-1e-7)&(b2>=-1e-7)&(b1+b2<=1.0000001)&(gap>.001),gap,100.))
  hits.append((int(k),val))
 return hits
def ascent(j,study):
 o,e,B,ss=g.local(j)
 a=X(o);e=e@A[::2,::2].T;B=B@A[::2,::2].T
 p=[];rows=[];offset=[]
 for k in [*range(27),53,54,*range(27,53),55]:
  h=st[j]['tread'][k];c=X([h['x'],h['z']])
  length=h['depth'];w=h['width']
  for i0 in np.arange(.05,length,.1):
   for b1 in np.arange(-w/2+.025,w/2,.05):
    loc=c+e*(min(i0,length-.01)-length/2)+B*b1
    if study and j==0 and k not in [53,55]:loc[0]=fx(loc[0])
    p.append([loc[0],h['y'],loc[1]]);rows.append(k);offset.append(b1)
 p=np.array(p);rows=np.array(rows);offset=np.array(offset)
 chk=scan(p,p[:,0],p[:,2],rows)
 data={}
 for k in dict.fromkeys(rows.tolist()):
  record={}
  for mesh,dist in chk:
   test=(rows==k)&(dist<7)
   if not test.any():continue
   re=test&(abs(offset)<1.5)
   record[str(mesh)]=[round(dist[test].min(),4),int(test.sum()),int(re.sum()),round(offset[test].min(),3),round(offset[test].max(),3)]
  if record:data[str(k)]=record
 return data
def run():
 print('gross/cover',deck.area,room.area,deck.intersection(work).difference(union([hull(q)for k,q in stairs[0].items()if 'tread' in k])).area)
 for xy,q in zip(pillars,columns):
  print(xy,'floor',round(q.difference(floor).area,2),'equip route min',round(q.distance(use),2),round(q.distance(routes),2), 'ground', sorted([k for k,p in ground.items() if q.intersects(p)]))
 bs=union([beamshape(a,b)for a,b in beams])
 print('beam hits',[(k,round(r.area,2))for k,r in obs(bs,14.01,15.193).items()]);print('columns',list(obs(union(columns),1.24,15.193)))
 print('cab',[(k,round(v0.area,3)) for k,v0 in obs(box(-18.2,-2.3,-12.8,3.5),16.21,23.4).items()])
 print('ops',len(ground))
 results={}
 for j in [0,1]:
  for h in [0,1] if not j else [0]:
   key=str(j)+'-'+str(h)
   a=ascent(j,h);results[key]=a
   ii=sorted(set(k for x in a.values()for k in x))
   print(key, {k:([i for i,x in a.items()if k in x],[i for i,x in a.items()if k in x and x[k][2]])for k in ii},a.get('42'))
 save(t/'head.json',results)
if __name__=='__main__':run()
