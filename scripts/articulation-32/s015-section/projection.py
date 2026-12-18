"""Full-depth elevations, transparent glazing, soft directional and contact shade.
The original cut planes are kept. No back wall is constructed."""
from views import *
from scipy.ndimage import gaussian_filter
from shapely.geometry import LineString,box
from shapely import intersection
from collections import Counter
from PIL import ImageFilter
def section(xyz,tr,k,m,w):
    z=xyz[:,2]
    cut=(z[tr].min(1)<0)&(z[tr].max(1)>0)
    pieces=[];caps=[]
    for g in np.unique(k[cut]):
        tag=m[g]['material']
        if tag.startswith('Person'):continue
        a=tr[cut&(k==g)]
        e=z[a]>0
        ii=np.argmax(np.where((e.sum(1)==1)[:,None],e,~e),axis=1)
        x,y,u=[a[np.arange(len(a)),(ii+j)%3] for j in range(3)]
        def at(v):return (xyz[x]+(xyz[v]-xyz[x])*(z[x]/(z[x]-z[v]))[:,None])[:,:2]
        qa,qb=at(y),at(u)
        caps.extend(solids(np.stack([qa,qb],axis=1),tag,w,64))
        valid=(np.linalg.norm(qa-qb,axis=1)>.002)&(np.maximum(qa[:,0],qb[:,0])>=0)&(np.minimum(qa[:,0],qb[:,0])<=w)&(np.maximum(qa[:,1],qb[:,1])>=0)&(np.minimum(qa[:,1],qb[:,1])<=64)
        for line in intersection([LineString(seg) for seg in np.stack([qa[valid],qb[valid]],axis=1)],box(0,0,w,64)) if valid.any() else []:
            if line.length>.002:pieces.append((tag,*np.round(line.coords,5).tolist()))
    return dict(w=w,d=64,segments=pieces,caps=caps)
def render(j,model,r=40):
    p,tr,k,m,mats=model
    a,b,w=views[j]
    o=np.array([a[0],-2,a[1]])
    h=np.array([b[0],0,b[1]]);up=np.array([0.,1.,0.]);n=np.cross(h,up)
    center=o+h*w*.5+up*32
    cam=R.Camera(center+n*80,center,round(w*r),64*r,64,up=up)
    xyz=screen(p,j)
    assert np.allclose(cam.project(p)/r,xyz[:,:2])
    data=section(xyz,tr,k,m,w)
    (TMP/f'cut{j}.json').write_text(json.dumps(data))
    z=xyz[:,2];sel=(z[tr].max(1)>0)
    use=np.array([not v['material'].startswith('Person') and v['material'] not in ('glass','ice') for v in m])
    sel&=use[k]
    colors=np.array([np.array(c[:3])**(1/2.2) for _,c in mats])
    for i,v in enumerate(m):
        tag=v['material']
        if tag in ('floor','retained','wall','partition','roof'):colors[i]=R.rgb('#E3DFD6')
        if tag in ('groundcover','canopy','frond','green','soil'):colors[i]=R.rgb(R.NATURAL[tag])
    pp,tt,ii=mo._clip_full(p,tr[sel],z)
    g=k[sel][ii];sc=R.Scene()
    sc.add(pp,tt,colors[g],'model',group=g);sc.done()
    L=.9*n+up-.46*h
    sh=R.shadow_map(sc,L,center,size=3000,extent=112)
    # A narrow source creates contact shade. A wider penumbra is evaluated from the same depth map.
    im,aux=R.render(sc,cam,sun=L,ambient=.72,shadows=sh,edges=False,dmin=79.9999,daylight=True)
    zbuf=(aux['zb']-80).astype('f4');hit=aux['hit'];gid=sc.G[aux['tri']]
    zbuf[~hit]=1000
    np.save(TMP/f'visible{j}.npy',zbuf)
    np.save(TMP/f'mesh{j}.npy',np.where(hit,gid,-1).astype('int16'))
    # Project glass as transmitted light. A ray leaving the envelope remains open.
    glazed,_=project(model,j,r,glass=True)
    behind=(glazed<zbuf-.002)
    shcam,shadow=sh
    light=np.zeros(hit.shape,'f4');ao=np.zeros_like(light)
    for y0 in range(0,zbuf.shape[0],100):
        sl=slice(y0,y0+100)
        yy,xx=np.meshgrid(np.arange(zbuf.shape[0])[sl],np.arange(zbuf.shape[1]),indexing='ij')
        pts=cam.world(xx,yy,80+zbuf[sl]).reshape(-1,3)
        q=shcam.cam(pts);ss=shcam.screen(q)
        val=np.zeros(len(q),'f4')
        for ang in np.arange(12)*2.4:
            radius=3+ang*.55
            ix=np.clip((ss[:,0]+radius*np.cos(ang)).astype(int),0,2999)
            iy=np.clip((ss[:,1]+radius*np.sin(ang)).astype(int),0,2999)
            val+=(shadow[iy,ix] > q[:,2]-.52)
        light[sl]=val.reshape(xx.shape)/12
    light=gaussian_filter(light,1.25)
    # Ambient occlusion, limited to close neighbours of the visible surface.
    edge=np.zeros_like(hit)
    for dy,dx in [(0,1),(1,0),(0,-1),(-1,0)]:
        diff=zbuf-np.roll(zbuf,(dy,dx),(0,1))
        edge |= diff>.65
        for stride in [3,9,20,36]:
            gap=zbuf-np.roll(zbuf,(stride*dy,stride*dx),(0,1))
            ao+=np.where((gap>.045)&(gap<3),np.minimum(gap*3,1),0)/16
    ao=gaussian_filter(ao,2.5)
    rgb=np.asarray(im).astype('f4')
    shade=(.91+.15*light-.41*ao-.17*edge)
    rgb*=shade[:,:,None]
    deep=np.clip((zbuf-12)/32,0,1)
    hall=np.array([elem['material'] in ('wall','retained','partition')for elem in m])[gid]
    # Atmospheric color is a function of actual depth; never paint an empty ray.
    blend=(.28*deep+.11*hall)[:,:,None]
    rgb=rgb*(1-blend)+blend*np.array([155,173,183])
    rgb[behind]=rgb[behind]*.77+np.array([152,209,226])*.23
    rgb[~hit&~behind]=0
    img=Image.fromarray(np.clip(rgb,0,255).astype('uint8'))
    crop=img.crop((0,3*r,img.width,63*r))
    crop.save(TMP/f'view{j}.png',dpi=(320,320))
    crop.thumbnail((900,1080));crop.save(TMP/f'check{j}.png')
    print(j,len(data['caps']),len(data['segments']),flush=True)
if __name__=='__main__':
    model=mo.source.load_glb(MODEL)
    for j in [0,1,2]:
        if len(sys.argv)==1 or str(j) in sys.argv:render(j,model)
