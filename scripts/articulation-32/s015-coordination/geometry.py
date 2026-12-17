"""Measured study in feet. Resolve parent names onto the local mesh, without rewriting either model."""
from pathlib import Path
from collections import defaultdict
import json, sys, re, hashlib
import numpy as np
import shapely as sh
from shapely.geometry import Polygon,LineString,Point,box,MultiPoint
from shapely.ops import unary_union as union
from shapely.affinity import affine_transform as transform
from scipy.spatial import cKDTree,ConvexHull
from scipy.optimize import linprog
src=Path(__file__).resolve().parent
t=Path('tmp/s015-coordination');v=Path('public/architectural-articulation/production-3.2/v1');s=v/'s015-1';out=v/'s015-coordination'
rd=lambda f:json.loads(f.read_bytes())
def sha(f):
    with f.open('rb') as stream:return hashlib.file_digest(stream,"sha256").hexdigest()
def save(file,data):file.write_text(json.dumps(data,indent=1,default=lambda a:a.tolist()),encoding='utf8')
model=s/'S015-Southern-Corner.glb'
parent=v.parents[1]/'production-3.1/v1/Southern.glb'
def prepare():
    t.mkdir(exist_ok=True,parents=True)
    sys.path.insert(0,str(src.parent/'s015-1'))
    from draw import mo
    for name,f in [('orig',parent),('cache',model)]:
        p,tr,k,m,_=mo.source.load_glb(f)
        np.savez(t/(name+'.npz'),P=p,T=tr,K=k)
        save(t/('orig.json' if name=='orig' else 'M.json'),m)
if __name__=='__main__' and 'prepare' in sys.argv:prepare()
g=np.load(t/'cache.npz');M=rd(t/'M.json')
tri=g['P'][g['T']];K=g['K']
lo=tri.min(1);hi=tri.max(1)
st=rd(v/'s015/evidence/occupied.json')['stairs']
u=rd(s/'evidence/Study.json')
nom=1.18458
finish=1.21458
def bounds(q):return q.min((0,1)),q.max((0,1))
def match():
    a=np.load(t/'orig.npz');p=a['P'];f=a['T'];m=rd(t/'orig.json')
    tree=cKDTree(tri.mean(1));names={};worst=0
    for j in [8,9,600,601,602,603,604,605,606,607]+[i for i,ob in enumerate(m) if ob['space'] in ('S-04','S-06','S-07') and ob['role']=='added']:
        for label,start,count in m[j]['elements']:
            if not ('stair' in label or 'landing' in label or 'tread' in label or '/ studio ' in label):continue
            first=m[j]['t0']+start//3;pts=p[f[first:first+count//3]]
            dist,ix=tree.query(pts.mean(1),k=4)
            errors=np.min(np.linalg.norm(pts[:,None,:,None]-tri[ix][:,:,None,:,:],axis=-1),axis=3).max(2)
            idx=ix[np.arange(len(pts)),errors.argmin(1)]
            err=errors.min(1).max()
            assert err<.001,(err,label)
            worst=max(worst,err)
            names[label]=idx.tolist()
    save(t/'index.json',dict(error=worst,parts=names,local=sha(model),source=sha(parent)))
if __name__=='__main__' or not (t/'index.json').exists():match()
meta=rd(t/'index.json')
assert meta['local']==sha(model) and meta['source']==sha(parent)
parts={name:tri[ix] for name,ix in meta['parts'].items()}
def hull(q):
    return MultiPoint(q.reshape(-1,3)[:,::2]).convex_hull
def sat(q,r):
    # Positive inscribed radius is an interior intersection, not a bounding-box hit.
    a,b=bounds(q);c,d=bounds(r)
    if np.min(np.minimum(b,d)-np.maximum(a,c))<.0005:return None
    if hull(q).intersection(hull(r)).area<1e-6:return None
    mid=(a+b+c+d)/4
    planes=[]
    for mesh in [q,r]:
        z=mesh-mid
        h=ConvexHull(z.reshape(-1,3))
        vol=abs(np.einsum('ij,ij->',z[:,0],np.cross(z[:,1],z[:,2]))/6)
        if abs(vol-h.volume)>.002:print('check convex',h.volume,vol,flush=True)
        planes.extend(h.equations)
    e=np.array(planes)
    opt=linprog([0,0,0,-1],A_ub=np.c_[e[:,:3],np.ones(len(e))],b_ub=-e[:,3],bounds=[(None,None)]*3+[(0,None)],method='highs')
    if opt.success and opt.x[3]>.0005:return [*list(opt.x[:3]+mid),opt.x[3]]
def local(j):
    tr=st[j]['tread']
    C=lambda i:np.array([tr[i]['x'],tr[i]['z']])
    a=C(0);e=C(26)-a;e/=np.linalg.norm(e);b=np.array([-e[1],e[0]])
    stair={n.split(' / ')[-1]:q for n,q in parts.items() if n.startswith('linear-edge-gallery/') and ('-second/' in n)==bool(j)}
    return a,e,b,stair
furn={n:q for n,q in parts.items() if n.startswith('S-')}
if __name__=='__main__':
    print('elements',len(parts),'registration',meta['error'])
    for j in range(2):
        a,e,b,stair=local(j)
        print('stair',j,len(stair))
        stairPol=union([hull(q)for q in stair.values()])
        for n,q in furn.items():
            if hull(q).intersects(stairPol):
                print(n,'under',hull(q).intersection(stairPol).area.round(2) if hasattr(hull(q).area,'round') else round(hull(q).intersection(stairPol).area,3),[r for r,m in stair.items() if sat(q,m)])
