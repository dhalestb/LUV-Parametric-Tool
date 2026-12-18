from common import *
# Intersect actual triangle edges with a horizontal or vertical cutting plane in world feet.
def cut(obj,origin,normal,right,up,bounds=None):
 P,T,tm,meta,_=obj
 h=(P-origin)@normal
 m=h[T];sel=(m.min(1)<0)&(m.max(1)>=0)
 t=T[sel];m=m[sel]
 u=(m<0)!=(np.roll(m,-1,axis=1)<0)
 i=t[u];j=np.roll(t,-1,axis=1)[u]
 pts=P[i]+(P[j]-P[i])*(h[i]/(h[i]-h[j]))[:,None]-origin
 lines=np.c_[pts@right,pts@up].reshape(-1,2,2)
 keep=np.linalg.norm(lines[:,1]-lines[:,0],axis=1)>.015
 keys=np.array([m['material'] for m in meta])[tm[sel]]
 return {str(k):lines[keep&(keys==k)].round(3).tolist() for k in np.unique(keys)}
def section(obj,p,q):
 X,Z=p;u=np.subtract(q,p);u=u/np.linalg.norm(u)
 return dict(p=p,q=q,u=u.tolist(),lines=cut(obj,[X,0,Z],[-u[1],0,u[0]],[u[0],0,u[1]],[0,1,0]))
result={}
for n in names:
 obj=source.load_glb(v/(n+'.glb'))
 result[n]={str(f['level']):cut(obj,[0,f['level']+3.83,0],[0,1,0],[1,0,0],[0,0,1]) for f in old(n+'-organization')['floors']}
 for i in ids:
  if i[0]!=n[0]:continue
  st=old(i)['study'];points=np.array(st['stair']['points'])[:,[0,2]]
  result[i]=section(obj,points[0].tolist(),points[min(12,len(points)-1)].tolist())
  print(i,points[0],points[min(12,len(points)-1)],list(result[i]['lines']))
 # Cut across an upper gallery and its tagged glass
 P,T,k,meta,_=obj
 for m in meta:
  if m['material']=='glass' and 'gallery' in str(m).lower():
   pts=P[T[m['t0']:m['t0']+m['nt']]]
   tri=pts[pts[:,:,1].mean(1)>33]
   if len(tri):
    tri=tri[np.argmax(np.ptp(tri[:,:,1],axis=1))]
    normal=np.cross(tri[1]-tri[0],tri[2]-tri[0])[[0,2]]
    if np.linalg.norm(normal)<.01:continue
    p=tri.mean(0)[[0,2]];u=normal/np.linalg.norm(normal)
    result[n+'Glass']=section(obj,p.tolist(),(p+u*10).tolist())
    print(n,m['name'],p,str(m['elements'])[:100]);break
result['Court']=section(source.load_glb(out/'Landscape.glb'),[1145,-2126],[1145,-2127])
target=Path('tmp/pdfs')
target.mkdir(parents=True,exist_ok=True)
(target/'B1-cuts.json').write_bytes(json.dumps(result,separators=(',',':')).encode())
