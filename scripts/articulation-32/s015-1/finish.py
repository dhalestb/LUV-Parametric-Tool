"""Remove the three redundant probe solids. Reconstruct the affected program finish boundary in 3D."""
import numpy as np,json
import shapely as sh
from shapely.geometry import Polygon
from shapely.ops import unary_union
def rebuild(P,T,K,M,mo,out):
    def top(ix,y):
        q=P[T[ix]]
        return unary_union([Polygon(v[:,::2]) for v in q[np.all(abs(q[:,:,1]-y)<.001,axis=1)]])
    def regions():
        for r in json.loads((mo.V31/'Southern.json').read_bytes())['regions']:
            area=Polygon()
            for ring in r['footprint']:area=area.symmetric_difference(Polygon(ring).buffer(0))
            yield r['id'],area
    regions=dict(regions());rm=np.zeros(len(T),bool);walks=[];floors={}
    for i,m in enumerate(M):
        for id,s,n in m['elements']:
            a=m['t0']+s//3;ix=slice(a,a+n//3)
            if 'S001-fabrication' in id and 'wearing surface' in id:
                rm[ix]=True;walks.append((id,top(ix,1.18458)))
            if id in ['S-04 / continuous occupied floor finish','S-05 / continuous occupied floor finish']:
                floors[id[:4]]=i,ix,top(ix,1.21458)
    zone=unary_union([h for _,h in walks])
    # Preserve real voids. Restrict new finish to the hidden existing slab at the same datum.
    retained=top(K==0,1.18458);base=retained.intersection(zone)
    data={'walks':[(n,h.area) for n,h in walks],'zone':zone.area,'slab':base.area,'rooms':{}}
    added=Polygon();prior=unary_union([v[2] for v in floors.values()])
    for id,(i,ix,h) in floors.items():
        part=base.intersection(regions[id]).difference(prior).difference(added)
        added=added.union(part)
        data['rooms'][id]=dict(existing=h.area,missing=part.area,finish=M[i]['material'],bounds=part.bounds)
    data.update(residual=base.difference(prior.union(added)).area,previousOverlap=prior.intersection(zone).area)
    # Rebuild both top surfaces as disjoint solids. Snap within source vertex precision.
    vs=[];ts=[];ks=[];offset=len(P);covered=sh.set_precision(Polygon(),.0001)
    # Node the joint once and share its exact vertices on both sides (including after GLB quantization).
    from shapely.ops import polygonize

    regions2={key:[] for key in floors}
    skin=prior.union(base).buffer(.00065,join_style=2).buffer(-.00065,join_style=2)

    pieces=polygonize(unary_union([skin.boundary,regions['S-04'].boundary]))
    for piece in pieces:
        pt=piece.representative_point()
        if not skin.covers(pt):continue
        key='S-04' if regions['S-04'].covers(pt) else 'S-05'
        if piece.area<.05:
            key=max(floors,key=lambda name:piece.intersection(floors[name][2]).area)
        regions2[key].append(piece)
    for id,(i,ix,h) in floors.items():
        rm[ix]=True
        region=sh.set_precision(unary_union(regions2[id]),.0005)
        covered=covered.union(region)
        lo,hi=P[T[ix],1].min(),P[T[ix],1].max()
        for poly in sh.get_parts(region):
            if poly.area<.00001:continue
            for face in sh.get_parts(sh.constrained_delaunay_triangles(poly)):
                q=np.array(face.exterior.coords)[:3]
                for y,direction in [(hi,1),(lo,-1)]:
                    pts=np.column_stack([q[:,0],np.full(3,y),q[:,1]])
                    if np.cross(pts[1]-pts[0],pts[2]-pts[0])[1]*direction<0:pts=pts[::-1]
                    vs.extend(pts);ts.append([offset,offset+1,offset+2]);ks.append(i);offset+=3
            for ring in [poly.exterior,*poly.interiors]:
                for (x,z),(u,w) in zip(ring.coords,list(ring.coords)[1:]):
                    vs.extend([[x,lo,z],[u,lo,w],[u,hi,w],[x,hi,z]])
                    ts.extend([[offset,offset+1,offset+2],[offset,offset+2,offset+3]]);ks.extend([i,i]);offset+=4
        data['rooms'][id].update(level=float(hi),area=region.area)
    P=np.vstack([P,(np.array(vs)*.3048).astype('f4').astype('f8')/.3048]);T=np.vstack([T[~rm],ts]);K=np.r_[K[~rm],ks]
    h1,h2=[top(K==i,1.21458) for i,_,_ in floors.values()]
    data.update(overlap=h1.intersection(h2).area,openInside=zone.buffer(-.001).difference(h1.union(h2)).area)
    print(data['overlap'],data['openInside'],data['rooms'])
    assert data['openInside']<.001 and data['overlap']<.001
    assert data['overlap']==data['openInside']==0
    (out/'evidence/Finish.json').write_text(json.dumps(data,indent=1))
    return P,T,K
