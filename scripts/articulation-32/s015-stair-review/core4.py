import sys,struct,json
from pathlib import Path
here=Path(__file__).resolve().parent;t4=Path('tmp/s015-stair-review').resolve();dst=t4/'review';dst.mkdir(parents=True,exist_ok=True)
prior=Path('reports/S015-Middle-Floor-Study')
sys.path.insert(0,str(Path('scripts/articulation-32/s015-middle').resolve()))
from proof import *
from shapely.affinity import rotate
from shapely.ops import substring
src4=here
GL=(prior/'S015-Inset-Cutaway.glb').read_bytes()
n=struct.unpack_from('<I',GL,12)[0]
doc4=json.loads(GL[20:20+n]);assert doc4['asset']['extras']['sourceSha256']==sha(g.model)
def mesh4(j):
 acc=doc4['accessors'][doc4['meshes'][j]['primitives'][0]['attributes']['POSITION']]
 return np.frombuffer(GL,'<f4',acc['count']*3,28+n+doc4['bufferViews'][acc['bufferView']]['byteOffset']).reshape(-1,3,3)/.3048
G0=1.185;MF=bounds(stairs[0]['switchback landing'])[1][1];UF=bounds(stairs[0]['upper arrival landing'])[1][1]
# first and last slab datum. Finish offset is measured separately
G0=MF-27*(MF-bounds(stairs[0]['switchback tread 0'])[1][1])/26
dy=(MF-G0)/27;dz=(UF-MF)/26;levels=[G0,G0+14*dy,MF,MF+13*dz,UF]
axes=[]
for j in (0,1):
 a0,ex,ez,h=g.local(j)
 mat=np.array([ex,ez])@A[::2,::2].T
 c=X(a0)-.475*mat[0];axes.append((c,mat))
def coords(j,x,z):
 a0,b0=axes[j];return a0+np.array([x,z])@b0
def mapq(j,p):
 a0,b0=axes[j];return affine_transform(p,[*b0[:,0],*b0[:,1],*a0])
def R4(j,a,b,c,d):return mapq(j,box(a,b,c,d))
def unmap(j,p):
 a0,b0=axes[j];return affine_transform(p,[*b0[0],*b0[1],*(-a0@b0.T)])
def pol(n):return union([hull(q) for q in n.values() if 'tread' in str(q.shape)])
def meas(j):
 sizes=[]
 allq=np.vstack([mesh4(ii) for ii in ([3,5]if not j else[6,7])])
 a0,b0=axes[j]
 for k in range(53):
  label='switchback tread '+str(k);p=alt[j][label];Y=bounds(p)[1][1]
  qt=allq[(np.abs(allq[:,:,1]-Y).max(1)<.0002)]
  pts=qt[(np.ptp(qt[:,:,::2]@b0[1],axis=1)>3.75)]
  local=(pts.reshape(-1,3)[:,::2]-a0)@b0.T
  loc=local[abs(local[:,1]-(0 if k<27 else 4))<1.94,0]
  sizes.append(float(loc.min()if k<27 else loc.max()))
 return sizes
if __name__=='__main__':
 print('levels',levels,axes)
 for j in [0,1]:
  nums=meas(j);print('nose',np.round(np.diff(nums[:27])*12,4),np.round(np.diff(nums[27:])*12,4))
  for x in [0,-2,-3.5,-4.6]:
   pad=R4(j,x-3.8,-1.9,x,1.9);pu=R4(j,x-3.8,2.1,x,5.9)
   print(j,x,'ground',round(pad.difference(floor).area,2),[(k,round(q.area,2))for k,q in obs(pad,1.26,7.90,excl).items()],'upper',round(pu.difference(slab).area,2),[(k,round(q.area,2))for k,q in obs(pu,30.71,37.33,excl).items()])
 print('angles',[str(z0)[:90]for z0 in [rd(g.v/'b1/Contours.json')['Southern']]])
