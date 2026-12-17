import sys
from pathlib import Path
sys.path.insert(0,str(Path('scripts/articulation-32/s015-stair-review').resolve()))
from check4 import *
import view4 as vw
from shapely.ops import nearest_points
import pymupdf as fitz
t6=Path('tmp/s015-c1').resolve();out6=t6/'review';src6=Path(__file__).resolve().parent
out6.mkdir(parents=True,exist_ok=True)
if __name__=='__main__':
 print('origin',axes)
 for y1,y2 in [(1.27,8.1),(16.3,22.9),(30.76,37.5)]:
  mask=hit(-55,-45,42,23,y1,y2)&~oldIDs
  print(y1,'elements',[(int(k),M[k]['name'][:39])for k in np.unique(K[mask])]);aa={}
  for k in np.unique(K[mask]):
   tri0=T[(K==k)&mask]
   pts=vw.crop(tri0,[(1,y1,1),(1,y2,-1)])
   if not len(pts):continue
   polys=sh.polygons(pts[:,:,[0,2]])
   aa[int(k)]=sh.union_all(sh.set_precision(polys,.001,mode='pointwise').buffer(0) if False else sh.buffer(polys,.002,quad_segs=1),grid_size=.002)
  (t6/f'p{int(y1)}.pkl').write_bytes(pickle.dumps(aa))
 print('door',[(h['id'],X(h['target']))for h in u['doors']])
 print('lift',[(k,b(T[K==k]))for k in [130,131,132]])
