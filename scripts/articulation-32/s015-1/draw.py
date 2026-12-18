"""Measured orthographic projections and exact triangle/plane intersection strokes from the review GLB."""
from assembly import *
from cut import solids
from PIL import Image
from shapely.geometry import LineString,box
from shapely import intersection
import gc
R=mo.R
F=np.array([1141.46246,-2446.11523])
U=np.array([.7449,-.5896]);U/=np.linalg.norm(U)
V=np.array([-U[1],U[0]])
# The return flight is four feet beside the outbound run.
runs=[(F-U*13,U,39.5),(F+U*26.5+V*4,-U,40)]
def make(key,o,h,up,w,d,ppf,limit=25):
    norm=np.cross(h,up)
    c=o+h*w*.5+up*d*.5
    W,H=round(w*ppf),round(d*ppf)
    cam=R.Camera(c+norm*80,c,W,H,d,up=up)
    dist=(P-o)@norm
    sel=(dist[T].min(1)<0)&(dist[T].max(1)>-limit)
    t=T[sel];k=K[sel];xy=cam.project(P)/ppf
    cut=(dist[t].max(1)>0)&(dist[t].min(1)<0)
    segments=[];caps=[]
    for g in np.unique(k[cut]):
        tag=M[g]['material']
        if tag.startswith('Person'):continue
        a=t[cut&(k==g)]
        e=dist[a]>0;one=e.sum(1)==1
        ii=np.argmax(np.where(one[:,None],e,~e),axis=1)
        x,y,z=[a[np.arange(len(a)),(ii+j)%3] for j in range(3)]
        def at(y):return xy[x]+(xy[y]-xy[x])*(dist[x]/(dist[x]-dist[y]))[:,None]
        a1,a2=at(y),at(z)
        caps.extend(solids(np.stack([a1,a2],axis=1),tag,w,d))
        valid=(np.linalg.norm(a1-a2,axis=1)>.015)&(np.maximum(a1[:,0],a2[:,0])>=0)&(np.minimum(a1[:,0],a2[:,0])<=w)&(np.maximum(a1[:,1],a2[:,1])>=0)&(np.minimum(a1[:,1],a2[:,1])<=d)
        for l in intersection([LineString(x) for x in np.stack([a1[valid],a2[valid]],axis=1)],box(0,0,w,d)) if valid.any() else []:
            if l.length>.015: segments.append((tag,*np.array(l.coords).round(4).tolist()))
    keep=np.array([M[i]['material'] not in ('glass','ice') for i in k])
    if key in ('ground','main','upper','key'):
        # Show furniture without figure silhouettes in plan.
        keep &= np.array([not M[i]['material'].startswith('Person') for i in k])
    sc=R.Scene();sc.add(P,t[keep],cols[k[keep]],key,group=k[keep]);sc.done()
    if key.startswith('flight'):
        # Projection-only scale figures on the two treads. Excluded from all occupied route tests.
        g=R.Scene()
        g.add(sc.P,sc.T,sc.C,'structure',group=sc.G)
        idx=12 if key.endswith('0') else 39
        tread=json.loads((OUT.parent/'s015/evidence/occupied.json').read_bytes())['stairs'][0]['tread'][idx]
        for v,t,color in pilot.person(tread['x']-.62*norm[0],tread['z']-.62*norm[2],tread['y']+.04,math.atan2(h[2],h[0]),'stand',5.63,idx):
            g.add(v,t,mo.rgb('#D6AD4F'),'scale')
        sc=g.done()
    horizontal=key in ('ground','main','upper','key')
    sun=np.array([.44,1,-.29]) if horizontal else .83*norm+np.array([0,1,0])-.55*h
    # Limit shadow casters to the part kept by this cut.
    pp,tt,ids=mo._clip_full(sc.P,sc.T,-(sc.P-o)@norm)
    shadow=R.Scene();shadow.add(pp,tt,sc.C[ids],key);shadow.done()
    sh=R.shadow_map(shadow,sun,c,2600,1.25*max(w,d,52))
    im,_=R.render(sc,cam,ambient=.74 if horizontal else .44,sun=sun,shadows=sh,edges=True,edge_strength=.42 if horizontal else .27,bg=(0,0,0),dmin=80,poche=None,fog=(82,80+limit,.24,(.6,.66,.68)))
    im.save(TMP/(key+'.png'),dpi=(300,300))
    im.thumbnail((1020,490));im.save(TMP/(key+'-proof.png'))
    (TMP/(key+'.json')).write_text(json.dumps(dict(w=w,d=d,segments=segments,caps=caps)))
    print(key,W,H,len(segments),flush=True)
def elev(xz,axis,w,key,k):
    make(key,np.array([xz[0],-2,xz[1]]),np.array([axis[0],0,axis[1]]),np.array([0,1,0]),w,64,k,38)
if __name__=='__main__':
    P,T,K,M,mats=mo.source.load_glb(OUT/'S015-Southern-Corner.glb')
    cols=np.array([np.array(c[:3])**(1/2.2) for n,c in mats])
    for i,m in enumerate(M):
        if m['material'].startswith('Person'):cols[i]=mo.rgb('#BA8941')
        if m["material"] in R.NATURAL and m["material"] in ("groundcover","canopy","green","frond","soil"):cols[i]=R.rgb(R.NATURAL[m["material"]])
        if m['material']=='glass':cols[i]=mo.rgb('#83B7BC')
    for key,x,y,z,w,d,k,lim in [('main',1128,5.185,-2518,1062/6.75,88,30,8),('ground',1068,5.185,-2518,232,136,11,8),('upper',1096,34.653,-2514,120,126,14,7),('key',1202,5.185,-2486,56,48,20,8)]:
        if key in sys.argv or len(sys.argv)==1:make(key,np.array([x,y,z+d]),np.array([1,0,0]),np.array([0,0,-1]),w,d,k,lim)
    if 'sections' in sys.argv or len(sys.argv)==1:
        for j,(a,b,w) in enumerate(runs):elev(a,b,w,'flight'+str(j),40)
        elev([1149,-2493.55],np.array([1,0]),49,'bench',40)
