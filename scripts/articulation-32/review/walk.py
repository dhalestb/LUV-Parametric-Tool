from pathlib import Path
import sys,json,numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import source,glbio
from raster import node_raster
d=source.OUT
out=d/'review'
out.mkdir(exist_ok=True)
read=lambda n:json.loads((d/(n+'.json')).read_bytes())
land=read('Landscape')
routes=read('review/Connections')
p=[];t=[]
for f in [source.V31/'Southern.glb',source.V31/'Northern.glb',out/'Landscape.glb']:
 P,T,k,meta,_=source.load_glb(f)
 mask=np.array([m['material'] not in ['canopy','frond'] for m in meta])[k]
 t.append(T[mask]+sum(len(g) for g in p));p.append(P)
P=np.vstack(p);T=np.vstack(t)
V=P[T]
T=T[(V[:,:,1].min(1)<18)&(V[:,:,0].min(1)<1220)&(V[:,:,2].min(1)<-2010)&(V[:,:,2].max(1)>-2330)]
zb=np.zeros((3200,1800));ii=zb.copy()
node_raster((P[:,[0,2]]-[1050,-2330])*10,P[:,1],T,1800,3200,zb,ii,False,-100)
W=land['strip']['walk']
W=[p for p in W if p[1]<-2126]+[[1150,-2113],[1150.8,-2110.4],[1151.3,-2107]]+[p for p in W if -2101<p[1] and p[1]<=land['strip']['walk'][92][1]]
A=np.unique(routes['Southern'],axis=0)[:,[0,2]].tolist()[::-1]
A=[p for i,p in enumerate(A) if i==0 or p!=A[i-1]]
B=np.unique(routes['Northern'],axis=0)[:,[0,2]].tolist()
B=[p for i,p in enumerate(B) if i==0 or p!=B[i-1]]
line=np.array([*A,[1076,-2290.5],*W[1:],*B])
def check(line,off):
 e=np.diff(line,axis=0);L=np.linalg.norm(e,axis=1)
 s=np.r_[0,np.cumsum(L)];u=e/L[:,None];a=np.arange(.01,s[-1],.08)
 q=np.column_stack([np.interp(a,s,f) for f in line.T])
 n=u[np.searchsorted(s[1:],a)];q+=np.c_[-n[:,1],n[:,0]]*off
 i,j=np.floor((q-[1050,-2330])*10).astype(int).T
 y=zb[j,i];dy=np.abs(np.diff(y));g=np.where(dy>.50)[0]
 if len(g):print(off,len(g),q[g[0]])
 return dict(offsetFt=off,length=float(a[-1]),maxStep=float(dy.max()),overHalfFoot=len(g),profile=[[round(float(v),2) for v in row] for row in np.c_[q[:,0],y,q[:,1]][::4]])
profiles=[check(line,v) for v in np.linspace(-2,2,41)]
for row in profiles:
 if row["offsetFt"]!=0:row.pop("profile")
print(profiles[20]["length"],max(row["maxStep"] for row in profiles))
(out/'Walk.json').write_text(json.dumps(dict(line=line.tolist(),checks=profiles),separators=(',',':')))
