"""Supplemental studio tests. Does not change any scoring code or approved source geometry."""
from assembly import *
from collections import deque
from math import dist
from shapely.geometry import box,Polygon,LineString,Point
from shapely.ops import unary_union
from shapely.affinity import rotate,translate
import hashlib,re
D=OUT/'evidence'
read=lambda n:json.loads(n.read_bytes())
g=read(D/'occupied.json')
b1=mo.B1
base=read(b1/'Access.json')['Southern']
field=unary_union([Polygon(r) for r in S['field']])
window=Polygon(S['outline'])
def multi(rings):
    a=Polygon()
    for r in rings:a=a.symmetric_difference(Polygon(r).buffer(0))
    return a
def flood(cells,pt):
    start=min(cells,key=lambda p:dist(p,pt));a={start:[start]};q=deque([start])
    while q:
        x,z=q.popleft()
        for v in [(x+1,z),(x-1,z),(x,z+1),(x,z-1)]:
            if v in cells and v not in a:q.append(v);a[v]=a[x,z]+[v]
    return a
def walkable(y):return set(map(tuple,g['grid'][str(y)]))
def near(a,pt):return min(a,key=lambda v:dist(v,pt))
def reach(a,pt):
    p=near(a,pt);return dict(steps=len(a[p])-1,gap=dist(p,pt),end=p,path=a[p])
def study():
    result={}
    gnd=walkable(1.185);up=walkable(30.653)
    upper=[]
    for v in g['bays'][-8:]:
        s=flood(up,v['point']);i=0 if v['room']=='S-06' else 1
        a=g['stairs'][i];e=a['tread'][-1]
        walk=reach(s,[e['x'],e['z']])
        total=v['upper'][0][1]['d']+a['walk']+a['flight']
        upper.append(dict(origin=v['point'],grid=walk,areaSamples=len(s),toFoot=total,toDoors=[total+g['ground'][n]['inside']['d'] for n in ['S1','S2']] if not i else [total+g['tests']['F2bottom']['d']+.7]))
    result['upper']=upper
    result['ground']={}
    for label in ['S-04','S-05']:
        bays=[v for v in g['bays'] if v['room']==label]
        result['ground'][label]=dict(count=len(bays),unbroken=sum(len(x['exits'])==2 and not any(e['breaks'] for k,e in x['exits']) for x in bays),maxShared=max(v['pairs'][0]['shared'] for v in base['samples'] if v['room']==label),longest=max(e['d'] for v in bays for k,e in v['exits']))
    result['separations']={a['id']+b['id']:dist(a['target'],b['target']) for i,a in enumerate(base['doors']) for b in base['doors'][i+1:]}
    drive=read(b1.parent/'Landscape.json')['vehicle']
    result['vehicleOverlap']={i['id']:LineString(i['publicProposal']).buffer(1.5).intersection(multi(drive['outline'])).area for i in base['doors']}
    result['queue']=[]
    queue=[(1238,-2472),(1241,-2472)]
    occupied={v for v in gnd if min(dist(v,p) for p in queue)>2.7}
    for v in base['samples']:
        if v['room']!='S-05':continue
        for e in v['options']:
            if min(LineString(e['path']).distance(Point(q)) for q in queue)<2.7:result['queue'].append([v['point'],e['id']])
    r=read(mo.V31/'Southern.json')
    rooms={v['id']:multi(v['footprint']) for v in r['regions']}
    result['staff']=[]
    for m,a,b in [(up,(1174,-2495),(1165,-2487)),(occupied,(1165,-2487),(1243,-2460)),(occupied,(1233,-2454),(1137,-2443)),(occupied,(1213,-2450),(1170,-2501))]:
        q=reach(flood(m,a),b);q['fabricationFt']=LineString(q['path']).intersection(rooms['S-04']).length if len(q['path'])>1 else None;result['staff'].append(q)
    # A stacked service reservation, parallel to the actual shaft and outside its approach.
    floors=read(b1/'Floors.json')[-2:]
    shaft=unary_union([multi(t['coreRings']) for t in floors])
    service=unary_union([multi(t['serviceRings']) for t in floors])
    prog=[multi(t['program']) for t in floors]
    stack=multi(floors[0]['rings']).intersection(multi(floors[1]['rings']))
    traces=unary_union([LineString(opt['path']).buffer(1.5) for x in base['samples'] if x['room'] in ('S-04','S-05','S-06') for opt in x.get('options',[])+x.get('partials',[])])
    protect=box(1161.5,-2491,1170,-2483)
    protect=protect.union(Point(1166.81,-2495.31).buffer(6.7)).union(Point(1177.82,-2496.49).buffer(6.7))
    choices=[]
    for x in range(1146,1177):
        for z in range(-2500,-2468):
            shape=translate(rotate(box(-4,-5,4,5),-39),x,z)
            if shape.intersects(protect) or not stack.covers(shape) or shaft.intersection(shape).area>.02 or service.intersection(shape).area>.02:continue
            if dist((x,z),(1161,-2483))>16:continue
            score=shape.intersection(traces).area+dist((x,z),(1161,-2483))*.12+sum(max(0,6-dist((x,z),v['bay']['point'])) for v in S['fittings'])*8
            choices.append((score,x,z,shape))
    _,x,z,shape=min(choices)
    result['C']=dict(center=[x,z],ring=list(shape.exterior.coords),routeBand=shape.intersection(traces).area, bays=[v.get("bay") for v in base["samples"] if v.get("bay") and Point(v["bay"]).distance(shape)<4],staffBand=[LineString(v["path"]).buffer(1.5).intersection(shape).area for v in result["staff"]])
    result['floors']=[]
    for j,t in enumerate(floors):
        row={k:t[k] for k in ('level','gross','lift','core','service','reserve','net','pct')}
        for name in 'ABC':
            test=shape if name=='C' else unary_union([Polygon(v['ring']) for v in t['options'][name]['pods']])
            row[name]=dict(area=test.area,share=100*(t['core']+test.area)/t['gross'],net=prog[j].intersection(test).area,crop=prog[j].intersection(window).intersection(test).area,field=test.intersection(field).area)
        result['floors'].append(row)
    result['proto']={t['formId']:{r['id']:r['recordedScore'] for r in t['scores'] if r['id']!='centralized'} for t in read(mo.source.ROOT/'public/architectural-articulation/descriptor-register.json')['forms'] if t['formId'] in ['gathering-stepped','gathering-linear','lobby-vertical-void']}
    result['bands']=read(mo.V31/'Site-checks.json')['bands']
    result['before']=read(mo.V31/'S015-furnished-evaluation.json')
    result['after']=read(D/'evaluation.json')
    result['sight']={k:{a:b for a,b in v.items() if a!='physical'} for k,v in read(D/'physical.json').items()}
    result['physical']=read(D/'detail.json')
    result['centralized']='Pending Daniel’s floor-by-floor confirmation'
    result['sources']={str(f.relative_to(mo.source.ROOT)):hashlib.sha256(f.read_bytes()).hexdigest() for f in [mo.V31/'Southern.glb',mo.V31/'Northern.glb',mo.V31/'S015.glb',mo.V31/'Interface.pdf',b1/'Review.pdf',b1.parent/'b2-2/N072-Waterfront.glb',*sorted((mo.source.ROOT/'public/approved-miami-clusters').glob('*.json.gz')),mo.source.ROOT/'docs/architectural-articulation/Design-7-Architectural-Brief.md',OUT/'S015-Southern-Corner.glb',OUT/'S015-Southern-Corner.blend']}
    for t in ['Southern','Northern']:assert result['sources'][str((mo.V31/(t+'.glb')).relative_to(mo.source.ROOT))]==read(mo.V31/(t+'.json'))['sha256']
    assert read(D/'Cameras.json')['sha256']==result['sources'][str((OUT/'S015-Southern-Corner.glb').relative_to(mo.source.ROOT))]
    result['pages']=read(D/'pages.json')
    result['preflight']=(TMP/'extracted/S015/check.txt').read_text(encoding='utf-8-sig').splitlines()
    assert len(result['preflight'])==6 and all('0 overset' in s and 'MISSING' not in s and 'LINK ' not in s for s in result['preflight'])
    (D/'Checks.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')
    for k in ('ground','C','vehicleOverlap','separations','queue','floors'):print(k,result[k])
    print([(a['origin'],a['grid']['steps'],a['toFoot'],a['toDoors']) for a in upper])
    print([(a['steps'],a['gap'],a['fabricationFt']) for a in result['staff']])
if __name__=='__main__':study()
