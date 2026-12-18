from test import *
from shapely import constrained_delaunay_triangles
turnPaths=[LineString([(29,-8),(32.78,-8),(32.78,-4),(29,-4)]),LineString([(-12.4,5.68),(-7.45,5.7),(-7.45,9.7),(-12.4,9.69)])]
aisle=LineString([(-7.45,6.64),(33.21,6.64)])
to1=LineString([(33.21,6.64),(33.21,.02),(32.77,-2.12),(32.77,-8.0)])
to2=LineString([(-7.45,6.64),(-7.45,5.7)])
toL=LineString([(-4.75,6.64),(-4.75,.64),(-12.31,.64)])
tableXs=[7,22];tz=11.56
seats=[(x+k,tz+z*2.42,z) for x in tableXs for k in [-1.98,1.98]for z in [-1,1]]
guards=[[(31.1,-9.77),(34.39,-9.77),(34.39,-1.97),(35.37,-1.97),(35.37,16.52),(1.13,16.52),(1.13,14.67),(-7.07,14.67),(-7.07,11.46),(-10.25,11.46)],[(30.4,-2.23),(31.16,-2.23),(31.54,-.38),(31.54,5.03),(-1.33,5.03),(-1.33,-2.17),(-12.20,-2.17)],[(-12.32,3.58),(-9.54,3.58),(-9.54,3.93),(-10.23,3.93)]]
rod=next(hull(q)for n,q in parts.items() if n.endswith('hanger 242'))
vrod=np.array(rod.centroid.coords[0])-np.array(next(hull(q) for n,q in parts.items() if n.endswith('hanger 243')).centroid.coords[0]);vrod*=1.25/np.linalg.norm(vrod)
def rectline(ln):return ln.buffer(1.5,cap_style=2,join_style=1)
def rng(j,alt0):
 q=(alt if alt0 else stairs)[j]
 return union([hull(h)for n,h in q.items() if 'tread' in n and 'strip' not in n])
if __name__=='__main__':
 for j in (0,1):
  tr=rectline(turnPaths[j])
  z=union([hull(q)for n,q in alt[j].items() if n.startswith(('rail','baluster'))])
  print('turn',j,tr.distance(z),tr.intersection(z).area,'support',tr.difference(union([deckAll,rng(j,True)])).area)
  for k in (0,1):
   h=alt[j] if k else stairs[j]
   s1=lambda a,b:union([hull(h['switchback tread '+str(no)])for no in range(a,b)])
   print('cuts',j,k,'ceiling',ceil.intersection(s1(30,43)).area,'finish',up.intersection(s1(40,53)).area,'slab',slab.intersection(s1(40,53)).area,'t42',*[round(hull(h['switchback tread 42']).intersection(p).area,4) for p in (ceil,up,slab)])
 print('post',vrod,translate(rod,*vrod).distance(deckAll), 'shaft gap',-12.15-shaftX(.64))
 print('routes',[(r.length,rectline(r).difference(deckAll).area)for r in (aisle,to1,to2,toL)])
 walking=union([*map(rectline,[aisle,to1,to2,toL,*turnPaths])])
 print('guard inter',[(LineString(a).distance(walking),LineString(a).intersection(walking).length)for a in guards])
 print('seats',min(walking.distance(box(x-.76,z-.75,x+.76,z+.75))for x,z,o in seats))
 print('room route',room.intersection(walking).area,'upper fragments',[(int(k),round(p.area,3))for k,p in obs(walking,16.25,23.197,[7,8,*range(454,462)]).items()])
 print('min under',min((15.197-b(q)[4],n) for n,q in parts.items() if n.startswith('S-04') and b(q)[4]<15 and hull(q).intersection(deck).area>0))
 print('s1s2',np.linalg.norm(X(u['doors'][0]['target'])-X(u['doors'][1]['target'])),'lengths',fd[0][1],fd[1][1], 'ends',[(round(x.length,1),x.coords[-1]) for x in paths[:3]])
 print('top',[(k,v)for k,v in rd(t/'head.json')['0-1'].items() if k in ('52','55')])
 print('floor',deck.intersection(floor).area,ceil.intersection(deck).area,'area',room.area-3*42.7)
 for j in [0,1]:
  print('test',j,'void cuts',[(k,round(hull(q).intersection(slab).area,2))for k,q in alt[j].items() if 'tread' in k and hull(q).intersection(slab).area>.01][:8])
 print('shaft',[(k,round(proj(T[K==k],16.197,23.45).intersection(box(-13.3,-1.11,-11.9,2.39)).length,2))for k in [130,131]])
