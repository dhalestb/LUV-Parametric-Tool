from common import *
from raster import node_raster
# Adjust common boundary vertices only. Keep every material, index, depth and elevation.
review=read('Review',a)
# The shared viewer uses files for its earlier Stage A drawings panel.
review.update(version='3.2-stage-b1',parent='Production 3.2 Stage A',checkpoint='a31b363709a36db14d4da2c8668dbcaeaeffa161')
j,b=glbio.read(a/'Landscape.glb')
buf=bytearray(b)
changes={}
for n in j['nodes']:
 m=n.get('extras',{}).get('material')
 if m not in ['crossing','drive','tactile']:continue
 prim=j['meshes'][n['mesh']]['primitives'][0]
 i=prim['attributes']['POSITION'];P=glbio.acc(j,buf,i)
 T=glbio.acc(j,buf,prim['indices']).reshape(-1,3)
 before=P.copy()
 for x,y in ([(1133.059,1130.55),(1135.05,1130.80)] if m=='tactile' else [(1135.723,1130.55),(1133.059,1131.60)]):
  hit=abs(before[:,0]-x)<.002
  assert hit.sum()>=2
  P[hit,0]=y
 def normals(p):
  q=p[T].astype(float)
  return np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])[:,1]
 left,right=normals(before),normals(P)
 assert ((left*right>0)|(left==0)).all()
 changes[m]=round(float((abs(right).sum()-abs(left).sum())/4),4)
 j['accessors'][i].update(min=P.min(0).tolist(),max=P.max(0).tolist())
assert changes['drive']==-changes['crossing']
js=json.dumps(j,separators=(',',':')).encode()
js+=b' '*(-len(js)%4)
file=out/'Landscape.glb'
file.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(buf),len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
review['site']['shared'].update(file='../../production-3.2/v1/b1/Landscape.glb',sha256=hashlib.sha256(file.read_bytes()).hexdigest())
review.pop('combined',None)
save('Review',review)
orig=land['vehicle']['crossings'][0]['ring']
after=[[1131.6 if abs(x-1133.059)<.002 else 1130.55 if abs(x-1135.723)<.002 else x,z] for x,z in orig]
prev=read('Walk',a)['line']
line=[p for p in prev if p[1]<-2140]+[[1133.451,-2139],[1138.3,-2135],[1143,-2127],[1150.85,-2114],[1150.85,-2110.4]]+[p for p in prev if p[1]>-2109]
def at(line,z):
 return [x+(z-u)*(y-x)/(v-u) for (x,u),(y,v) in zip(line,line[1:]) if min(u,v)<=z<max(u,v)]
def samples(line,step=.06):
 q=np.array(line);e=np.diff(q,axis=0);l=np.linalg.norm(e,axis=1);u=e/l[:,None]
 s=np.r_[0,np.cumsum(l)];t=np.arange(.001,s[-1],step)
 return np.c_[np.interp(t,s,q[:,0]),np.interp(t,s,q[:,1])],u[np.searchsorted(s[1:],t)],t
P,T,tm,meta,_=source.load_glb(file)
pins=[]
for m in meta:
 for label,i,c in m['elements']:
  if 'terrace crossing bollards' in label:
   points=P[np.unique(T[m['t0']+i//3:m['t0']+(i+c)//3])]
   pins.extend([[float(points[:,0].min()+.3+5*k),float(points[:,2].mean())] for k in range(5)])
p=[];t=[]
for f in [file,v/'Northern.glb',v/'Southern.glb']:
 P,T,tm,meta,_=source.load_glb(f)
 t.append(T[np.array([m['material'] not in ('canopy','frond') for m in meta])[tm]]+sum(len(x) for x in p));p.append(P)
P=np.vstack(p);T=np.vstack(t);V=P[T]
T=T[(V[:,:,1].min(1)<18)&(V[:,:,0].min(1)<1220)&(V[:,:,2].min(1)<-2010)&(V[:,:,2].max(1)>-2330)]
zb=np.zeros((3200,1800))
node_raster((P[:,[0,2]]-[1050,-2330])*10,P[:,1],T,1800,3200,zb,zb.copy(),False,-100)
def test(path,half):
 q,u,t=samples(path)
 h=[];clear=[];trans=[]
 for off in np.linspace(-half,half,41):
  w=q+np.c_[-u[:,1],u[:,0]]*off
  x,z=np.floor((w-[1050,-2330])*10).astype(int).T
  y=zb[z,x]
  h.append(y)
  for X,Z in w[(w[:,1]>=-2139)&(w[:,1]<-2113)]:
   a,b=sorted(at(after,Z));clear.append(min(X-a,b-X))
  if off==0:trans=np.c_[t,q,y][::3].round(4).tolist()
 h=np.array(h);missing=int((h<0).sum());h[h<0]=np.nan
 return dict(length=t[-1],missing=missing,step=np.nanmax(abs(np.diff(h,axis=1))),crossFallRange=np.nanmax(np.nanmax(h,axis=0)-np.nanmin(h,axis=0)),minY=np.nanmin(h),maxY=np.nanmax(h),margin=min(clear) if clear else None,profile=trans)
result=test(line,2)
for z in [-2139,-2113]:
 print(z,at(prev,z),at(line,z))
center,_,_=samples(line,.01)
pinGap=[min(float(np.linalg.norm(center-p,axis=1).min()) for p in pins if abs(p[1]-z)<1)-.3 for z in [-2141.6,-2110.4]]
print(changes,pinGap,str(result)[:170])
assert result['margin']>0 and result['step']<.481 and not result['missing'] and min(pinGap)>2
save('Route',dict(result,line=line,before=orig,after=after,pins=pins,postClearRadius=pinGap,deltaFt2=changes,beforeX=at(prev,-2139)[0],ramps=[test(m['points'],2.45) for m in land['strip']['ramps']]))
