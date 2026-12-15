"""N072 working scene. Feet, Y up. Elevations inherited from the registered 3.1 context."""
import sys, json, functools, runpy
from pathlib import Path
import numpy as np
HERE=Path(__file__).resolve().parent
PREV=HERE.parent/'b2-1'
sys.path.insert(1,str(PREV))
import model as mo
OUT=mo.source.OUT/'b2-2'
OUT.mkdir(exist_ok=True)
mo.OUT=OUT
import pilot, checks
from model import GROUND, MEZZ
TMP=mo.source.ROOT/'tmp/b2-2'
TMP.mkdir(parents=True,exist_ok=True)
SECTION=-1983.5
CROP=-4.5   # drawing limit only
def record(name, data):
    (OUT/(name+'.json')).write_text(json.dumps(data,indent=1,default=lambda x:x.tolist()))

def profiles():
    p,t,k,m,_=mo.source.context()
    names=np.array([i['trail'][1] for i in m])
    sel=np.isin(names[k],['Site','Water','Retaining Wall']) & (p[t][:,:,0].max(1)>1320)
    t,k=t[sel],k[sel]
    # Include every original change of slope, plus the actual section and both end cuts.
    q=p[np.unique(t)]
    zset=np.unique(np.r_[np.arange(-2088.,-1887.),SECTION,q[(q[:,0]>1330)&(q[:,2]>-2088)&(q[:,2]<-1888),2]])
    rows=[]
    for z in zset:
        # Probe infinitesimally inside a panel at shared vertices.
        h=p[:,2]-(z+1e-7)
        e=h[t];sel=(e.min(1)<0)&(e.max(1)>=0)
        a=t[sel];u=(e[sel]<0)!=(np.roll(e[sel],-1,1)<0)
        i=a[u];j=np.roll(a,-1,1)[u]
        l=(p[i]+(p[j]-p[i])*(h[i]/(h[i]-h[j]))[:,None]).reshape(-1,2,3)
        def edge(key):
            v=l[names[k[sel]]==key].reshape(-1,3)
            v=v[(v[:,0]>1330)&(v[:,0]<1400)]
            y=v[:,1].max()
            return v[abs(v[:,1]-y)<.00001,0],y
        x,grade=edge('Site');w,cap=edge('Retaining Wall');sea,tide=edge('Water')
        rows.append([z,x.max(),grade,w.min(),cap,w.max(),tide,sea.min()])
    return np.array(rows)

def volume(z,lines,levels):
    # Jointed top surface, continuous retained mass below. Shared vertices at each break.
    n=len(z); cols=len(lines); pts=[]; faces=[]
    for zz,xx,yy in zip(z,np.array(lines).T,np.array(levels).T):
        pts.extend([(x,y,zz) for x,y in zip(xx,yy)])
        pts.extend([(xx[-1],CROP,zz),(xx[0],CROP,zz)])
    stride=cols+2
    for r in range(n-1):
        for j in range(stride):
            a=r*stride+j;b=r*stride+(j+1)%stride
            faces.extend([(a,a+stride,b),(b,a+stride,b+stride)])
    for j in range(1,stride-1):
        # Fan from the lower landward point, preserving the grade break.
        a=(n-1)*stride
        faces.extend([(stride-1,j-1,j),(a+stride-1,a+j,a+j-1)])
    return np.array(pts),np.array(faces,int)

@functools.lru_cache(None)
def context():
    z,s,y,w,c,f,b,_=profiles().T
    parts=[volume(z,[z*0+1160,s,w],[y,y,c]),volume(z,[w,f],[c,c]),volume(z,[f,z*0+2200],[b,b])]
    # Widen only the seaward crop edge so the horizon does not end at the section box.
    ocean=parts[2][0]
    far=ocean[:,0]>2199
    ocean[far,2]=-1988+(ocean[far,2]+1988)*14
    labels=['Site','Retaining Wall','Water']
    p=[];t=[];k=[];m=[];off=0
    for i,(v,a) in enumerate(parts):
        p.append(v);t.append(a+off);off+=len(v);k.extend([i]*len(a))
        m.append(dict(name=labels[i],trail=['N072',labels[i]]))
    return np.vstack(p),np.vstack(t),np.array(k),m,None

def survey():
    st=profiles();p,t,k,m,_=context()
    rows=[]
    for i in range(3):
        edges=t[k==i][:,[[0,1],[1,2],[2,0]]].reshape(-1,2)
        assert np.all(np.unique(np.sort(edges,1),axis=0,return_counts=True)[1]==2)
        assert set(map(tuple,edges))==set(map(tuple,edges[:,::-1]))
    for z in np.arange(-2052.,-1931.99,.25):
        seg,groups=mo.cut(p,t,k,m,[0,0,z+0.000001],[0,0,1],[1,0,0],[0,1,0])
        def span(i,h):
            q=seg[groups==i].reshape(-1,2)
            return q[q[:,1]>h,0]
        land=span(0,0);wall=span(1,0);water=span(2,-3)
        orig=[np.interp(z,st[:,0],v) for v in st.T]
        err=max(abs(land.max()-wall.min()),abs(wall.max()-water.min()),abs(wall.min()-orig[3]),abs(wall.max()-orig[5]))
        assert err<1e-4,(z,err)
        rows.append([z,*orig[1:],err])
    record('Frontage',dict(columns=['Z','old edge','grade','wall inside','cap','wall outside','water Y','old water X','max joint error ft'],
        stations=rows,graphicCut=CROP,closedVolumes=3,modelRange=[st[0,0],st[-1,0]]))
    a=np.array(rows);print(a[0],a[-1],a[a[:,0]==SECTION],(a[:,3]-a[:,1]).min(),(a[:,3]-a[:,1]).max(),a[:,-1].max())

_day=pilot.day
def studio_day(seats):
    return [f for f in _day(seats) if f['seed'] not in (15,16)]
pilot.day=studio_day

if __name__=='__main__':
    survey()
    runpy.run_path(str(PREV/'floorcheck.py'),run_name='__main__')
    # Interior geometry and N4 threshold unchanged. Preserve B2.1 access measurements.
    record('Checks',json.loads((mo.source.OUT/'b2-1/Checks.json').read_bytes()))

