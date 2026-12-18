"""Only virtual probes, no changes to the model. Independent of the board drawing."""
from geometry import *
import pickle
from shapely.affinity import translate
result=[]
def poly(a,e,b,x0,x1,y0,y1):
    return Polygon([a+e*x+b*y for x,y in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]])
def yhit(x,z):
    ids=(lo[:,0]<=x)&(hi[:,0]>=x)&(lo[:,2]<=z)&(hi[:,2]>=z)
    v=tri[ids];ka=K[ids]
    a,b,c=v[:,0],v[:,1]-v[:,0],v[:,2]-v[:,0]
    d=b[:,0]*c[:,2]-b[:,2]*c[:,0]
    d[np.abs(d)<1e-10]=np.nan
    u=((x-a[:,0])*c[:,2]-(z-a[:,2])*c[:,0])/d
    w=((z-a[:,2])*b[:,0]-(x-a[:,0])*b[:,2])/d
    y=a[:,1]+u*b[:,1]+w*c[:,1]
    return sorted((round(y[i],5),int(ka[i])) for i in np.where((u>=0)&(w>=0)&(u+w<=1))[0])
for j in (0,1):
    area,obs,zones,sp,approach,mid,bays,furniture,floor=pickle.load(open(t/f'views{j}.pickle','rb'))
    a,e,b,stair=local(j)
    rec={'proposals':{}}
    for idx in (0,1):
        print('foot',j,idx,yhit(*(a+idx*.95*e+1.66*b))[:10])
    pts=[a+e*(-.49)+b*i for i in [-1.5,0,1.5]]
    last=poly(a,e,b,-3.53,-.484,-1.5,1.5)
    rec['last']=[k for k,q in obs.items() if last.intersects(q)]
    rec['head']=[min(y for y,k in yhit(*p) if y>finish+.01)-finish for p in pts]
    print(j,rec)
    for i in ([5,12,13] if j==0 else [8]):
        key='S-04 / studio '+str(i)
        d=bays[key];A=d['A'];U=d['U'];V=d['V'];rack=d['rack']
        walls=union([q for k,q in obs.items() if not k.startswith('S-04 /')])
        print(i,'gap to rear structure',rack.distance(walls))
        others=union([q for k,q in furniture.items() if k.startswith('S-04') and not k.startswith(key+' / ')])
        sweep=union([q for k,q in furniture.items() if k.startswith(key+' / ') and not re.search('hanger|light|diffuser',k)]+[d['front'],d['rear']]).convex_hull
        candidates=[]
        for r in range(13):
            for m in range(-12,13):
                shift=-r*.25*V+m*.25*U
                q=translate(sweep,*shift)
                if q.distance(walls)<.05 or q.intersects(others) or not floor.covers(q) or q.distance(last)<.2:continue
                candidates.append((round(np.linalg.norm(shift),3),r,m,shift))
        candidates.sort(key=lambda w:w[0])
        print('possible',i,candidates[:2])
        if candidates:
            length,r,m,shift=candidates[0]
            q=translate(sweep,*shift)
            rec['proposals'][i]=dict(groupShift=shift,travel=length,front=r*.25,along=m*.25,toWall=q.distance(walls),toOther=q.distance(others),padGap=q.distance(last))
        if i==5:
            # Keep the desk in place. Carry the light on an extended channel clear of both turn tests.
            hanger=next(q for k,q in furn.items() if k.endswith('hanger 242'))
            p=hull(hanger);q=translate(p,*(-1.25*U));ext=translate(mid,*(e*.3))
            center=np.array(q.centroid.coords[0])
            print('hanger',q.distance(mid),q.distance(ext),center,yhit(*center))
            rec['hanger']={'existing':list(p.centroid.coords[0]),'test':center,'gap':q.distance(mid),'extensionGap':q.distance(ext),'overhead':yhit(*center)}
            if i in rec['proposals']:
                dv=rec['proposals'][i]['groupShift']
                print('fixed suspension; shifted rear',q.distance(translate(sweep,*dv)))
    result.append(rec)
save(t/'options.json',result)
