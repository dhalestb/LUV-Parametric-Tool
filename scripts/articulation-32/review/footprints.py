from pathlib import Path
import sys,json,numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import source,glbio
from raster import node_raster
from PIL import Image,ImageDraw
d=source.OUT
out=d/'review'
out.mkdir(exist_ok=True)
read=lambda n:json.loads((d/(n+'.json')).read_bytes())
r=lambda n:json.loads((source.V31/(n+'.json')).read_bytes())
land=read('Landscape')
# Orthographic silhouettes of the actual developed model on a common cell grid.
result={}
for name in source.SAVED:
 P,T,k,meta,_=source.load_glb(source.V31/(name+'.glb'))
 lo=np.floor(P[:,[0,2]].min(0));hi=np.ceil(P[:,[0,2]].max(0))
 include=np.array([m['material'] not in ['frond','canopy','green','groundcover'] for m in meta])[k]
 feats=r(name+'-organization')['features']
 for scale in [4,8]:
    w,h=((hi-lo)*scale).astype(int);xy=(P[:,[0,2]]-lo)*scale
    z=np.zeros((h,w));i=z.copy()
    node_raster(xy,P[:,1],T[include],w,h,z,i,False,-100)
    def mask(rings):
        from PIL import ImageChops
        a=Image.new('1',(w,h))
        for ring in rings:
            b=Image.new('1',(w,h));ImageDraw.Draw(b).polygon([tuple(p) for p in (np.array(ring)-lo)*scale],fill=1)
            a=ImageChops.logical_xor(a,b)
        return np.array(a)
    active=i>=0
    occupied=active.copy()
    table={}
    for f in sorted(feats,key=lambda f:f['id']!='vertical-walls'):
        m=mask(f['rings'])
        table[f['id']]=float(np.sum(m&occupied))/scale**2
        occupied&=~m
    table['outsideFeature']=float(occupied.sum())/scale**2
    table['wholeMesh']=float(active.sum())/scale**2
    table['nonAmphitheater']=table['wholeMesh']-table['vertical-walls']
    result.setdefault(name,{})[scale]=table
    print(name,scale,table)
(out/'Footprints.json').write_text(json.dumps(result,indent=2))
