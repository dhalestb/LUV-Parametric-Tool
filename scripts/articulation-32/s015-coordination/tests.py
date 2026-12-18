"""Test alternatives in scratch coordinates, never on the model."""
from geometry import *
import pickle
from shapely.affinity import translate
opt=rd(t/'options.json')
report=dict(brief='Revision 002',status='Review only. No architectural adoption.',sha256={'Southern.glb':meta['source'],model.name:meta['local']},matchedElements=len(parts),maxVertexErrorFt=meta['error'],units='ft, ft². World plan axes X, Z. Vertical axis Y.',heightScreen=7,frontScreen=3,rearScreen=2,finishedFloor=1.215,groundReference=1.185,stairs={})
for j in (0,1):
    area,obs,zones,sp,approach,mid,bays,furniture,floor=pickle.load(open(t/f'views{j}.pickle','rb'))
    a,e,b,stair=local(j)
    rec=rd(t/f'measure{j}.json')
    rec['approachToFirstRiser']={k:opt[j][k] for k in ['last','head']}
    report['stairs']['F'+str(j+1)]=rec
    rec['support']=[]
    for i in range(3):
        for side in [-1,1]:
            q=stair[f'stair carriage {i}-{side}']
            rec['support'].append(dict(index=i,side=side,bottom=float(bounds(q)[0][1]),top=float(bounds(q)[1][1]),onFinish=hull(q).intersection(floor).area))
    row=u['stairs'][j]
    rec['walking']={'mid':row['mid']['conflicts'],'midLossCount':row['mid']['edgeMiss'],'upper':row['arrival']['zone'],'t42':row['runs'][42]['bands'][-5],'recordedRouteToDoor':u['lower'][0] if not j else u['lower2']}
    rec['equipmentTests']={}
    route=union([LineString(p['q']).buffer(1.5,cap_style=2)for p in [*u['lower'],u['lower2']]])
    for i in ([5,12,7,13,2] if j==0 else [8,11]):
        key='S-04 / studio '+str(i)
        d=bays[key];A=d['A'];U=d['U'];V=d['V'];rack=d['rack']
        walls=union([q for k,q in obs.items() if not k.startswith('S-04 /')])
        inside=union([q for k,q in furniture.items() if k.startswith(key+' / ') and not re.search('hanger|light|diffuser',k)])
        R=rec['equipmentTests'][i]=dict(existingRackGap=rack.distance(walls),existingStripToRoute=d['front'].distance(route),existingRouteEncroachment=inside.intersection(route).area)
        if i not in (5,12,8):continue
        trial=opt[j]['proposals'][str(i)]
        dx,dz=trial['groupShift']
        q=translate(inside,dx,dz)
        rear=translate(d['rear'],dx,dz)
        front=translate(d['front'],dx,dz)
        newrack=translate(rack,dx,dz)
        trial.update(rackGap=newrack.distance(walls),frontToRoute=front.distance(route),equipmentRouteOverlap=q.intersection(route).area,frontRouteOverlap=front.intersection(route).area,rearRouteOverlap=rear.intersection(route).area)
        trial['sweepConflicts']=[]
        for n,mesh in furn.items():
            if not n.startswith(key+' / ') or re.search('hanger|light|diffuser',n):continue
            test=mesh+np.array([dx,0,dz])
            for tag,r in stair.items():
                if sat(test,r):trial['sweepConflicts'].append([n,tag])
        R['trialOnly']=trial
        print(i,R)
    if not j:
        trial=opt[j]['hanger']
        hanger=next(q for k,q in furn.items() if k.endswith('hanger 242'))
        lamp=next(q for k,q in furn.items() if k.endswith('light channel 240'))
        dx,dz=np.subtract(trial['test'],trial['existing'])
        vec=np.array([dx,0,dz])
        trial['partConflicts']=[k for k,q in stair.items() if sat(hanger+vec,q) or sat(lamp+vec,q)]
        trial['sweptChannelGap']=min(bounds(q)[0][1]-bounds(lamp)[1][1]for k,q in stair.items() if hull(np.concatenate([lamp,lamp+vec])).intersects(hull(q)))
        rec['hangerTrial']=trial
        print(trial)
    print('support',rec['support'][:3])
save(out/'Coordination.json',report)
