from pathlib import Path
import sys,struct,json,os
src=Path(__file__).resolve().parent;t=Path('tmp/s015-middle').resolve();out=t/'review';i=Path('fixtures/architectural-articulation/s015')
out.mkdir(parents=True,exist_ok=True)
root=Path('scripts/articulation-32')
sys.path.insert(0,str(root/'s015-coordination'))
import geometry as g
from geometry import np,rd,save,sha,sh,Polygon,LineString,Point,box,union,hull,bounds,M,u,st,tri,K
np.set_printoptions(precision=3,suppress=True)
f=(i/'S015-Middle-Floor-Study.glb').read_bytes()
n=struct.unpack_from('<I',f,12)[0]
G=json.loads(f[20:20+n]);buf=f[28+n:];ex=G['asset']['extras']
assert sha(g.model)==ex['sourceSha256']
r=ex['reviewToSourceGlb_metres']
A=np.array([r[k+'Axis'] for k in 'xyz']);O=np.array(r['origin'])/.3048;O[1]=0
def L(a):return (np.array(a)-O)@A.T
def W(a):return np.array(a)@A+O
def X(a):return (np.array(a)-O[::2])@A[::2,::2].T
def world(a):return np.array(a)@A[::2,::2]+O[::2]
def acc(j):
 a=G['accessors'][j];b=G['bufferViews'][a['bufferView']];m={'VEC3':3,'SCALAR':1}[a['type']]
 return np.frombuffer(buf,{5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']],m*a['count'],b.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,m)
def meshes():
 for j,h in enumerate(G['nodes']):
  if 'mesh' not in h:continue
  for p in G['meshes'][h['mesh']]['primitives']:
   pts=acc(p['attributes']['POSITION']).astype(float)/.3048;pts[:,1]+=r['origin'][1]/.3048
   yield j,h['name'],pts[acc(p['indices']).ravel()].reshape(-1,3,3) if 'indices' in p else pts.reshape(-1,3,3)
stud={j:q for j,h,q in meshes()}
T=L(tri);lo=T.min(1);hi=T.max(1)
def hit(x1,z1,x2,z2,y1=-100,y2=100):return (lo[:,0]<x2)&(lo[:,2]<z2)&(hi[:,0]>x1)&(hi[:,2]>z1)&(lo[:,1]<y2)&(hi[:,1]>y1)
def b(q):return np.round(np.array(bounds(q)).ravel(),3)
def ls(mask):
 for k in np.unique(K[mask]):print(k,M[k]['name'][:68],b(T[(K==k)&mask]))
stairs=[{n:L(q)for n,q in g.local(j)[3].items()}for j in range(2)]
parts={n:L(q) for n,q in g.parts.items()}
ev=rd(g.v/'s015/evidence/occupied.json')
if __name__=='__main__':
 print(O,A)
 for j,h,q in meshes():print(j,h,len(q),b(q))
 for j in range(2):
  print('treads',[(k,np.round([*X([p['x'],p['z']]),p['y']],3)) for k,p in enumerate(st[j]['tread']) if k in (0,26,27,42,52,53,54,55)])
 ls(hit(-28,-16,30,12,14,24))
