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
import hashlib,gzip,collections
def letters(items):
    return dict(collections.Counter(v['letter'] for v in items))
def geometry(items):
    res=[]
    for l in items:
        p=np.array(l['mesh']['positions']).reshape(-1,3)
        ctr=(p.max(0)+p.min(0))/2
        # Convex projection is the station envelope used by continuousFormation.
        xy=sorted(set(map(tuple,p[:,[0,2]])))
        def hull(pts):
            q=[]
            for x,y in pts:
                while len(q)>1:
                    a,b=q[-2];u,v=q[-1]
                    if (u-a)*(y-b)-(v-b)*(x-a)>0:break
                    q.pop()
                q.append((x,y))
            return q[:-1]
        res.append(dict(id=l['id'],center=ctr.tolist(),letter=l['letter'],hull=hull(xy)+hull(xy[::-1])))
    return res
path=Path('src/components/polygonExperiment')
registry={m['id']:{k:{v:m[k][v] for v in ['entry','statements','parameters'] if v in m[k]} for k in ['A','B']} for m in json.loads((path/'adaptive-registry.json').read_bytes())['items']}
studies={}
for key in ['linear-edge-gallery','room-within-volume','vertical-walls','vertical-void-lobby/40-10','compressed-sequential-lobby/20-15','linear-gallery-lobby/reference-77']:
    raw=gzip.decompress(Path('public/allocated-studies/'+key+'.json.gz').read_bytes())
    m=json.loads(raw);typ=key.split('/')[0]
    studies[typ]=dict(reference=key,hash=hashlib.sha256(raw).hexdigest(),metrics=m['metrics'],population=letters(m['letters']),registry=registry.get(typ))
    if typ=='vertical-walls':studies[typ]['stations']=geometry(m['letters'])
result=dict(references=studies)
for name,id in source.SAVED.items():
    raw=json.load(gzip.open('public/approved-miami-clusters/'+id+'.json.gz'))
    model=raw['design']['architecture']
    rec=result[name]=dict(rules={},plan=[],polygon=r(name)['polygon'])
    for member in model['provenance']['members']:
        typ=member['typology']
        ls=[l for l in raw['orientation']['components'] if l['id'].startswith(typ+'/') or (typ=='flat-deep-plan-plate' and l['id'].startswith('boundary-'))]
        print(typ,member.get('sourceCount'),letters(ls))
        layers=[l for l in model['planLayers'] if l['typology']==typ]
        rec['rules'][typ]=dict(source=member,population=letters(ls),layerCount=len(layers),examples=[l['name'] for l in layers[:5]])
        if typ=='vertical-walls':
            assert studies[typ]['hash']==member['sourceStudyHash']
            rec['stations']=geometry(ls)
            rec['plan']=[dict(name=l['name'],top=l.get('top'),contours=l['contours']) for l in layers]
    del raw,model
(out/'Rules.json').write_text(json.dumps(result,separators=(',',':')))
# Absolute projected area of closed upper and lower skins, divided by two.
P,T,tm,meta,_=source.load_glb(d/'Landscape.glb')
areas={}
for m in meta:
    for label,i,count in m['elements']:
        f=T[m['t0']+i//3:m['t0']+(i+count)//3]
        a,b,c=P[f].transpose(1,0,2)
        area=float(np.abs(np.cross(b-a,c-a)[:,1]).sum()/4)
        if m['material'] not in ('canopy','frond','green','groundcover'):areas[label]=round(area,4)
        if 'ramp lane' in label:
            V=P[np.unique(f)]
            # vertices are ordered left then right, duplicated at the base
            l,rt=np.split(V[:len(V)//2],2);center=(l+rt)/2
            print(label,area,np.linalg.norm(np.diff(center[:,[0,2]],axis=0),axis=1).sum())
(out/'Surfaces.json').write_text(json.dumps(areas,indent=1))
print(studies['vertical-walls']['population'])
