from design import *
import pickle
def examine(j,tag):
 a,mat=axes[j];res={}
 for name,p,eq in planes(j,tag):
  left,z,right,w=unmap(j,p).bounds;aa,bb=eq;h0,h1=sorted([left*aa+bb,right*aa+bb])
  m=hit(*p.bounds,h0-.35,h1+H+.1)&~oldIDs
  hist={}
  for k,q in [(int(k),T[m&(K==k)]) for k in np.unique(K[m])]+[(n,flatbox(v,h,d))for n,v,h,d in extra if v.intersects(p)]:
   uv=(q[:,:,[0,2]]-a)@mat.T;v=np.dstack([uv,q[:,:,1]-aa*uv[:,:,0]-bb])
   v=v[(v[:,:,2].max(1)>.0001)&(v[:,:,2].min(1)<H+.0001)]
   for tr in v:
    q0=list(tr)
    for d,c,sign in [(0,left,1),(0,right,-1),(1,z,1),(1,w,-1),(2,.0001,1),(2,H,-1)]:q0=clip(q0,d,c,sign)
    if not len(q0):continue
    qq=np.array(q0);p2=sh.MultiPoint(qq[:,:2]).convex_hull
    if p2.length<1e-6:continue
    hist.setdefault(k,[]).append((p2,qq[:,2].min(),qq[:,2].max()))
  res[name]={k:(union([r[0] for r in v]),min(r[1]for r in v),max(r[2]for r in v)) for k,v in hist.items()}
 return res
def cuts(j,res):
 # Clearance volume, step plates & edge carriages. Measure excess skin over return width.
 a,mat=axes[j]
 shapes={}
 for k,s0,y1,y2 in [(136,ceil,24.985,25.145),(0,under.union(slab),30.122,30.653),(139,up,30.493,30.683)]:
  parts0=[]
  for n,ob in res.items():
   if n not in ('R3','P3','R4'):continue
   for key0,(p0,lo0,hi0)in ob.items():
    if (key0==k or (key0==141 and k==139)):parts0.append(mapq(j,p0).intersection(s0))
  parts0+=[p.intersection(s0)for rid,p,y in steps(j)if y>y1 and y-.32<y2]
  # sloping carriage 0.73 below the pitch, section depth .20, plus rails
  for n,p,(slope,inter) in planes(j):
   if n not in ('R3','R4'):continue
   for b1,b2,depth in [(2.1,5.9,-3.1),(2.22,2.39,.93),(5.61,5.78,.93)]:
    x1=(y2+depth-inter)/slope;x2=(y1-H-inter)/slope
    parts0.append(p.intersection(R4(j,x1,b1,x2,b2)).intersection(s0))
  shapes[k]=union([i for i in parts0 if i.area>1e-6]).buffer(0)
 return shapes
def trk(j,upper=False,other=False):
 loc=Point(lane(j)[3 if upper else 0]);q=LineString(X(u['upper'][j*6]['q']))if upper else paths[2 if other else j]
 if upper:return LineString([*q.coords,loc.coords[0]])
 p0=substring(q,q.project(loc),q.length)
 return LineString([loc.coords[0],*p0.coords])
def transit(j,half=False):
 r=versions['C'][j][1]
 return sum(math.hypot((n-1)*r,levels[k+1]-levels[k])for k,n in enumerate(Fq[:2 if half else 4]))+(7.6 if half else 19.2)
def run():
 dat={}
 for j in range(2):
  d=dat[j]=examine(j,'C')
  for n,ob in d.items():print(j,n,[(k,round(p0.area,3),round(mn,3),round(mx,3),list(np.round(p0.bounds,2)))for k,(p0,mn,mx) in ob.items() if p0.length>.01])
  print('cuts',[(k,round(a0.area,3),np.round(unmap(j,a0).bounds,3))for k,a0 in cuts(j,d).items()])
  print('overlap',j,[(int(k),round(p0.intersection(work).area,2),round(y-1-4.4,1))for k,p0,y in steps(j) if p0.intersection(work).area>0])
  print('pad',j,[(i1,round(p0.intersection(work).area,3),round(p0.intersection(use).area,3))for i1,p0 in enumerate(pads4(j))])
  print('stair',transit(j),transit(j,True))
  print('base/approach',j)
  q=trk(j)
  print(q.length,list(q.coords)[:2], [(k,round(a0.area,2))for k,a0 in obs(rectline(q).buffer(-.002),1.26,7.92,list(range(454,462))).items()])
  print('upper',[(round(LineString([*X(h['q']),lane(j)[3]]).length,2),h['check']['breaks'][0]['at'])for h in u['upper'][0:6] if not j]or[(round(LineString([*X(h['q']),lane(j)[3]]).length,2),h['check']['breaks'][0]['at'])for h in u['upper'][6:]])
  print('turn',round(trial_walk(j).length,4),'approach to upper',np.round(X(u['upper'][j*6]['q'][-1]),2))
  print('existing',[(round(hull(alt[j]['switchback tread 42']).intersection(p).area,3))for p in (ceil,up,slab)])
 print('doors',[(v['id'],w['id'],round(math.dist(v['target'],w['target']),2))for i,v in enumerate(u['doors']) for w in u['doors'][i+1:]])
 print('alternate',trk(0,False,True).length,'offset',newdeck.intersection(work).area, newdeck.intersection(ceil).area, 'post',min(q.distance(routes)for q in columns),min(q.distance(use) for q in columns))
 print('ground',[(j,round(pads4(j)[0].difference(floor).area,2),round(pads4(j)[4].difference(slab).area,2))for j in range(2)])
 (t4/'dat.pkl').write_bytes(pickle.dumps(dat))
if __name__=='__main__':run()
