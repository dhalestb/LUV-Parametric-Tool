"""Pair distributions and geometric costs of hypothetical travel. Never counts a failed segment as verified."""
from assembly import *
from shapely.geometry import Polygon,LineString,Point
from shapely.ops import unary_union
import hashlib,math
rd=lambda f:json.loads(f.read_bytes())
D=OUT/'evidence'
old=rd(OUT.parent/'s015/evidence/Checks.json')
g=rd(D/'Study.json')
def regions(m):
    for r in m['regions']:
        h=Polygon()
        for ring in r['footprint']:h=h.symmetric_difference(Polygon(ring).buffer(0))
        yield r['id'],h
rooms=dict(regions(rd(mo.V31/'Southern.json')))
def room(q,upper=False):
    ids = ('S-06','S-07') if upper else ('S-03','S-04','S-05')
    return {k:round(LineString(q).intersection(rooms[k]).length,3) for k in ids}
def split(a,b):
    same=0
    for x,y in zip(a,b):
        if x!=y:break
        same+=1
    common=LineString(a).intersection(LineString(b))
    return dict(at=a[same-1],length=LineString(a[:same]).length if same>1 else 0,totalShared=common.length,rejoin=[p for p in a[same:] if p in b[same:]][:1])
field=unary_union([Polygon(q)for q in S['field']])
result=dict(doorSeparation=old['separations'],vehicle=old['vehicleOverlap'],walks=[room(v['q']) for v in g['visit']],conditional=[],preserved={},field=field.area)
for name,digest in old['sources'].items():
    assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==digest,name
    result['preserved'][name]=digest
for name,digest in rd(TMP/'preserve.json').items():
    assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==digest,name
result['preservedFiles']=len(rd(TMP/'preserve.json'))
for i,h in enumerate(g['upper']):
    k=int(i>=6);j=1-k
    cross=h['toLink']['length']+LineString(g['cross']['link']).length+g['fromLink'][j]['length']+g['stairs'][j]['arrivalGap']+g['stairs'][j]['recorded3D']
    arm=lambda l:g['lower'][0]['length'] if not l else g['lower2']['length']
    result['conditional'].append(dict(floor=h['origin'],local=h['foot']+arm(k),viaPair=cross+arm(j),split=split(h['q'],h['toLink']['q']),remoteBound=h['foot']+math.dist(g['remote']['exit'],[1141.46246,-2446.11523] if k==0 else [1117.18103,-2409.58264]),localFoot=h['foot'],longFoot=old['upper'][i]['toFoot']))
result['cross']=dict(area=LineString(g['cross']['link']).length*3,rooms=room(g['cross']['link'],upper=True))
result['event']=[field.contains(Point(1266,p[0])) for p in g['visitor']['event']]
result['turns']=[[[q['u']for q in a if q['edges'] or q['blocked']][:1]for a in h]for h in g['stepTurn']]
result['grades']='All Centralized grades pending floor-by-floor confirmation.'
(D/'Comparisons.json').write_text(json.dumps(result,indent=2))
print(result['walks'],result['cross'],result['event'])
for h in result['conditional']:print(round(h['local'],1),round(h['viaPair'],1),h['split'])
