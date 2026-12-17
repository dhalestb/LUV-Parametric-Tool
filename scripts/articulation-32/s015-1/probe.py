from assembly import *
from shapely.geometry import Polygon
from shapely.ops import unary_union
# Verify the quantized top faces in the packaged model itself.
P,T,K,M,_=mo.source.load_glb(OUT/'S015-Southern-Corner.glb')
def plan(n):
 i=next(j for j,q in enumerate(M) if q['name']==n)
 a=P[T[K==i]]
 return unary_union([Polygon(t[:,::2])for t in a[np.all(abs(a[:,:,1]-1.215)<.0001,axis=1)]])
one,two=plan('S-04 / floor'),plan('S-05 / ash')

assert not one.intersection(two).area
print('No overlapping S-04 / S-05 top faces in GLB')
