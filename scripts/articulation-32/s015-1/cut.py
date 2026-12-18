"""Cut-plane geometry. Only closed section loops receive solid poche."""
import numpy as np
import shapely as sh
from shapely.ops import polygonize,unary_union
def solids(pairs,tag,w,d):
    if tag not in ['wall','partition','retained','roof','floor','terrazzo','ash','glass','ice','tread','limestone','walk','stair']:return []
    lines=np.array(pairs).round(4)
    if not len(lines):return []
    loops=list(polygonize(unary_union(sh.linestrings(lines))))
    # Classify each face independently so openings and nested loops stay open.
    picked=[]
    a,b=lines[:,0,:],lines[:,1,:]
    for face in loops:
        if face.area<.0001:continue
        x,y=face.representative_point().coords[0]
        mask=(a[:,1]>y)!=(b[:,1]>y)
        u,v=a[mask],b[mask]
        if np.count_nonzero(u[:,0]+(y-u[:,1])*(v[:,0]-u[:,0])/(v[:,1]-u[:,1])>x)%2:picked.append(face)
    cap=unary_union(picked).intersection(sh.box(0,0,w,d))
    return [[tag,[list(poly.exterior.coords)]+[list(h.coords) for h in poly.interiors]] for poly in sh.get_parts(cap) if poly.area>.0001]
