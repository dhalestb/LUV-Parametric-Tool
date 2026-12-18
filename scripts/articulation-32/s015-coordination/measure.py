"""Clearance probes are project review dimensions, not equipment specifications or construction approval."""
from geometry import *
def clip(q,h,sign):
    ans=[]
    for x,y in zip(q,q[1:]+q[:1]):
        a,b=(x[1]-h)*sign,(y[1]-h)*sign
        if a>=0:ans.append(x)
        if a*b<0:ans.append(x+(y-x)*a/(a-b))
    return ans
def projected(ids,y0,y1):
    geoms=[]
    for i in ids:
        pts=clip(clip(list(tri[i]),y0,1),y1,-1)
        if len(pts)>2:geoms.append(MultiPoint(np.array(pts)[:,::2]).convex_hull)
    return union(geoms)
def face(x,z,dx,dz):
    return Polygon([x+z*i+dx*j for i,j in dz])
def rect(a,e,b,x,y,w,d):
    return Polygon([a+e*i+b*j for i,j in [(x,y),(x+w,y),(x+w,y+d),(x,y+d)]])
def xy(bb):return np.array(bb.centroid.coords[0])
def bodies(plane):
    x,y,X,Y=plane.bounds
    ids=np.flatnonzero((hi[:,0]>x)&(lo[:,0]<X)&(hi[:,2]>y)&(lo[:,2]<Y)&(hi[:,1]>finish+.008)&(lo[:,1]<finish+7))
    cols={}
    for k in np.unique(K[ids]):
        sub=ids[K[ids]==k];name=M[k]['name']
        if name.startswith('Person'):continue
        geom=projected(sub,finish+.008,finish+7).intersection(plane)
        if not geom.is_empty:cols[name]=geom
    return cols
def floorAt(y):
    ix=np.flatnonzero(np.max(abs(tri[:,:,1]-y),axis=1)<.001)
    return union(sh.set_precision(sh.polygons(tri[ix][:,:,[0,2]]),.0005))
floor=floorAt(finish)
deck=floorAt(30.68333)
furniture={n:hull(q) for n,q in furn.items()}
bays={}
for name,q in furniture.items():
    if 'radiused work surface' not in name:continue
    key=name.rsplit(' / ',1)[0]
    def select(tag):return next(p for n,p in furniture.items() if n.startswith(key+' / '+tag))
    rack=select('tool rack');A=xy(q);B=xy(rack);V=B-A;H=np.linalg.norm(V);V/=H;U=np.array([V[1],-V[0]])
    ext=np.array(q.exterior.coords)-A;w=(ext@U).max();d=(ext@V).max()
    rz=(np.array(rack.exterior.coords)-A)@V
    back=rz.max()
    lip=min(((np.array(r.exterior.coords)-A)@V).min()for n,r in furniture.items() if n.startswith(key+' / tool tray'))
    bays[key]=dict(work=q,rack=rack,front=rect(A,U,V,-w,-d-3,2*w,3),rear=rect(A,U,V,-w,back+.005,2*w,2),gap=lip-d,A=A,U=U,V=V)
def minH(polys,region):
    z=[(bounds(q)[0][1]-finish,n)for n,q in polys.items() if hull(q).intersection(region).area>.0001]
    return min(z) if z else (None,None)
def run(j):
    a,e,b,stair=local(j)
    def R(*args):return rect(a,e,b,*args)
    z={n:hull(q) for n,q in stair.items()}
    basic={n:q for n,q in stair.items() if n.startswith(('switchback','turning','upper arrival','stair carriage'))}
    zones={label:union([z[n] for n in basic if cond(n)]) for label,cond in {
      'lower':lambda n:n.startswith('switchback tread') and int(n.split()[-1])<27,
      'return':lambda n:n.startswith('switchback tread') and int(n.split()[-1])>=27 or n=='turning tread',
      'landing':lambda n:n=='switchback landing','arrival':lambda n:n=='upper arrival landing'}.items()}
    sp=union(list(z.values()))
    area=R(-12,-16,55,36)
    obs=bodies(area)
    keys=[key for key,h in bays.items() if key.startswith('S-04') and h['work'].distance(sp)<7]
    polygons={}
    approach=R(-3.53,-1.50,3,3)
    approachFull=R(-3.53,-1.90,3,3.80)
    records={}
    for name,reg in [('approach',approach),('fullwidth',approachFull)]:
        rec=records[name]={'hits':{},'unsupported':reg.difference(floor).area}
        for key,val in obs.items():
            if val.intersects(reg):rec['hits'][key]=val.intersection(reg).area
        rec['nearest']=min((val.distance(reg),key)for key,val in obs.items()if 'linear-edge-gallery / stair'!=key and 'linear-edge-gallery / steel'!=key)
        rec['bench']=min((v.distance(reg),key)for key,v in furniture.items() if key.startswith('S-04') and 'hanger' not in key)
        print(name,rec)
    solid={};rows=[]
    for n,poly in furniture.items():
        if not poly.intersects(sp):continue
        name=n.split(' / ')[1];q=furn[n]
        for r,g in z.items():
            if not g.intersects(poly):continue
            hit=sat(q,stair[r])
            if hit:solid[n+' vs '+r]=hit
            if r not in basic or not n.startswith('S-04') or g.intersection(poly).area<1e-6:continue
            rows.append([float(bounds(stair[r])[0][1]-bounds(q)[1][1]),n,r])
    print(j,'solid hits',solid)
    stats={}
    for typ,zone in zones.items():
        deckpieces={n:q for n,q in basic.items() if not n.startswith('stair carriage') and z[n].intersection(zone).area>0.6*z[n].area}
        air=[bounds(q)[0][1]-finish for q in deckpieces.values()]
        steel=[bounds(q)[0][1]-finish for n,q in basic.items() if n.startswith('stair carriage') and z[n].intersection(zone).area>.55*z[n].area]
        low=union([z[n] for n,q in basic.items() if bounds(q)[0][1]<finish+7]).intersection(zone)
        stats[typ]=dict(underside=[min(air),max(air)],lowArea=low.area,steel=[min(steel),max(steel)] if steel else None,footprint=zone.area)
    print('head',stats)
    for key in keys:
        data=bays[key];rec=records[key]={'rackGap':data['gap'],'distance':min(v.distance(sp)for name,v in furniture.items() if name.startswith(key+' / '))}
        for tag in ('work','rack','front','rear'):
            region=data[tag]
            rec[tag]=dict(plan=region.intersection(sp).area,under=minH(basic,region),unsupported=region.difference(floor).area)
            if tag in ('front','rear'):
                rec[tag]['obstructions']={k:round(q.intersection(region).area,3)for k,q in obs.items()if q.intersects(region) and q.intersection(region).area>.0002}
        for select,title in [(('hanger','light channel','diffuser'),'lights'),(('display arm','articulation','jig base'),'arm'),(('work surface','tool rack','tray','socket','trestle','trough','plate','upright'),'case')]:
            rec[title]=min([row for row in rows if row[1].startswith(key+' / ') and any(q in row[1] for q in select)],default=None)
        print(key,round(rec['rackGap'],2),round(rec['distance'],3),*[ (q,round(rec[q]['plan'],2),rec[q]['under'][0],round(rec[q]['unsupported'],2),rec[q].get('obstructions'))for q in ('front','rear')],rec['arm'],rec['case'],rec['lights'])
    mid=R(25.975-1.5,-1.5,3,7)
    hanger={}
    if not j:
        h=next(q for n,q in furn.items() if n.endswith('hanger 242'))
        pole=hull(h);moved=pole # search within existing 6 ft channel
        lamp=bays['S-04 / studio 5'];origin=lamp['A']
        for offset in [0,.5,1,1.5,2,2.5]:
            from shapely.affinity import translate
            dp=(xy(pole)-origin)*(-offset/np.linalg.norm(xy(pole)-origin))
            moved=translate(pole,*dp)
            print('move',offset, np.round(dp,2),moved.distance(mid),moved.distance(z['switchback landing']),moved.distance(sp))
        for offs in [0,1,1.5,2]:
            dp=e*offs
            moved=translate(pole,*dp)
            print('test',offs,dp,moved.distance(mid),moved.distance(sp))
        hanger['position']=xy(pole)
        hanger['gap']=pole.distance(z['switchback landing'])
        hanger['intersects']=pole.intersects(mid)
    save(t/f'measure{j}.json',dict(foot=a,axis=e,solidHits=solid,overlaps=sorted(rows),zones=stats,tests=records,hanger=hanger))
    import pickle
    with (t/f'views{j}.pickle').open('wb') as stream:pickle.dump((area,obs,zones,sp,approach,mid,bays,furniture,floor),stream)
for j in range(2):run(j)
