from space import *
import pickle
from shapely.affinity import translate
bays=pickle.loads((g.t/'views0.pickle').read_bytes())[6]
bays={int(n.split()[-1]):{k:xform(h[k])for k in ['work','rack','front','rear']}for n,h in bays.items() if n.startswith('S-04 /')}
work=union([h[k]for h in bays.values()for k in ['work','rack']])
use=union([h[k]for h in bays.values()for k in h])
room=Polygon([(-7.2,4.9),(35.5,4.9),(35.5,16.65),(1.,16.65),(1.,14.8),(-7.2,14.8)])
# Shaft right face tapers with the local axes
def shaftX(z):return -12.260614-(z+2.826405)*.2346/6.996
side=Polygon([(shaftX(-2.3),-2.3),(-1.2,-2.3),(-1.2,4.9),(-7.2,4.9),(-7.2,3.80),(-9.63,3.80),(-9.63,3.67),(shaftX(3.67),3.67)]).difference(land[1])
bridge=Polygon([(31.075,-2.10),(35.5,-2.10),(35.5,4.9),(31.45,4.9),(31.45,-.38)])
fx=lambda x:6.825+(x-6.825)*.96
def adjust(q):
 a=q.copy();a[:,:,0]=fx(a[:,:,0]);return a
alt=[{n:adjust(q) for n,q in stairs[0].items()},stairs[1]]
# keep first nosing, threshold and alt outer boundary fixed
for n in ['upper arrival landing','switchback landing']:alt[0][n]=stairs[0][n]
cap=box(31.095,-9.9,32.075,-2.1)
gap=Polygon([(-7.2,3.8),(-7.2,11.608),(-7.265,11.608),(-7.228,3.8)]).difference(land[1])
# Fill to the exact measured seam and to the lobby
gap=box(-7.28,3.8,-7.2,11.61).difference(land[1])
deck=union([room,side,bridge,cap,gap]).buffer(0)
deckAll=union([deck,*land]).buffer(.001).buffer(-.001)
F=16.197
zones={'PDF':full,'inset':deck}
inch=.0833333
fd=[(h['q'],h['length'])for h in (u['lower'][0],u['lower2'])]
paths=[LineString(X(h)) for h,d in fd]+[LineString(X(u['lower'][1]['q']))]
for v0 in u['visit']+u['returnVisit'] if isinstance(u['returnVisit'],list) else u['visit']:
 if 'q'in v0 and len(v0['q'])>1:paths.append(LineString(X(v0['q'])))
routes=union([p.buffer(1.5)for p in paths])
if __name__=='__main__':
 print('deck',deck.area,deckAll.geom_type,deckAll.area, 'room',room.area, 'top',up.area)
 for n,d in zones.items():
  print(n,'worktop',d.intersection(work).area,'operator',d.intersection(use).area,'ceiling',d.intersection(ceil).area, 'overlap',[(j,round(b['work'].intersection(d).area,2))for j,b in bays.items()if b['work'].intersects(d)])
  for l,q in parts.items():
   if 'hanger' in l and b(q)[1]<15 and hull(q).intersects(d):print('rod',l)
 print('stitch',bridge.distance(land[0]),gap.distance(land[1]))
 print('projections',[(k,round(d.area,2))for k,d in obs(deck.buffer(-.005),15.20,23.2).items()])
 print('sill',b(T[K==132]),'ground stage',(len(paths)))
 obstacles=obs(box(-14,-10,36,18),1.24,15.18)
 save(t/'ground.json',{str(k):sh.to_wkt(p,rounding_precision=5) for k,p in obstacles.items()})
 print('obs',list(obstacles))
 free=union([use,routes,*obstacles.values()]).buffer(.55)
 for z in [-5,-2,0,1,2,3,4,5,6,7,8,9,11,13,14,15,16]:
  p=LineString([(-13,z),(36,z)]).intersection(deck).difference(free);print(z,[(round(g0.bounds[0],1),round(g0.bounds[2],1))for g0 in sh.get_parts(p)if g0.length>.15])
