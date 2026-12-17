"""Measure the two original F1 section planes in project feet. No model writes."""
from pathlib import Path
import sys,json
import numpy as np
from PIL import Image
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'s015-1'))
from draw import runs,mo,R,F,U,V,solids
from raster import raster
BASE=mo.source.OUT
PARENT=BASE/'s015-1'
MODEL=PARENT/'S015-Southern-Corner.glb'
TMP=mo.source.ROOT/'tmp/s015-section'
OUT=BASE/'s015-section'
read=lambda p:json.loads(p.read_bytes())
stairs=read(BASE/'s015/evidence/occupied.json')['stairs'][0]['tread']
views=runs+[(np.array([1149,-2493.55]),np.array([1.,0.]),49)]
def screen(p,j):
    a,b,w=views[j];q=p[:,::2]-a
    return np.column_stack((q@b,62-p[:,1],q@np.array([b[1],-b[0]])))
def project(model,j,res=9,rev=False,short=False,glass=False):
    p,t,k,m,_=model; xyz=screen(p,j)
    if rev:xyz[:,2]*=-1
    width=round(views[j][2]*res);height=64*res
    lo=xyz[t,2].min(1);hi=xyz[t,2].max(1)
    sel=(hi>0)&(lo<38 if short else True)
    sel&=np.array([not str(r['material']).startswith('Person') and (glass or r['material'] not in ('glass','ice')) for r in m])[k]
    z=np.full((height,width),1e18);ids=np.full(z.shape,-1,np.int64)
    ix=np.where(sel)[0]
    raster(np.ascontiguousarray(xyz[:,:2]*res),xyz[:,2].copy(),np.ascontiguousarray(t[ix]),width,height,z,ids,True,0.)
    return z,np.where(ids>=0,ix[ids],-1)
def name(model,ix):
    if ix<0:return 'open'
    m=model[3][model[2][ix]]
    for n,s,l in m['elements'] or []:
        if s<=3*(ix-m['t0'])<s+l:return n
    return m['name']
if __name__=='__main__':
    for idx in [0,12,26,27,39,52,53,54,55]:
        step=stairs[idx];q=np.array([step['x'],step['z']])-F
        print(idx,round(q@U,3),round(q@V,3),step['y'],step['width'],step['depth'])
    for typ,file in [('local',MODEL),('parent',mo.V31/'Southern.glb')]:
        model=mo.source.load_glb(file)
        for j in [0,1]:
            out={}
            for key,options in [('all',{}),('prior',dict(short=True)),('rev',dict(rev=True)),('glass',dict(glass=True))]:
                if typ=='parent' and key=='prior':continue
                z,ix=project(model,j,12,**options)
                out[key+'Z']=z;out[key+'ID']=ix
                if key=='all':
                    for x,y in ([(26,22),(28,16),(28,7),(22,25)] if not j else [(4,24),(10,9),(13,25),(22,14),(34.5,38),(34,44)]):
                        a,b=int((62-y)*12),int(x*12)
                        print(typ,j,x,y,round(z[a,b],2),name(model,ix[a,b])[:92])
            np.savez_compressed(TMP/f'{typ}{j}.npz',**out)
