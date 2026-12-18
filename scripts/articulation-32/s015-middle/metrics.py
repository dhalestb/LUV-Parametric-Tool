from proof import *
walking=union([*map(rectline,[aisle,to1,to2,toL,*turnPaths])])
gpass=[(round(LineString(gg).distance(walking),3),round(LineString(gg).intersection(walking).length,2))for gg in guards]
data=dict(floorAdd=deck.area,inclusive=deckAll.area,room=room.area,other=deck.area-room.area,uncovered=room.area-room.intersection(walking).area,ceiling=deck.intersection(ceil).area,fullShelf=full.intersection(work).area,fullroom=full.area,shade=deck.intersection(work).difference(rng(0,False)).area,coverage=deck.intersection(work).area,overlap=deck.intersection(use).area,guard=gpass,wing=walking.difference(deckAll.union(rng(0,1)).union(rng(1,1))).area,ends=[(rectline(turnPaths[j]).distance(union([hull(q)for n,q in alt[j].items() if n.startswith(('rail','baluster'))])))for j in (0,1)],overhead=rd(t/'head.json'),columns=pillars,paths=[list(vv.coords)for vv in paths],localToSourceFt=dict(rotation=A,origin=O),links=[],routes=[],tests=[])
print(str(data)[:520])
for j in (0,1):
 p=rectline(turnPaths[j])
 print('pad',p.difference(deckAll.union(rng(j,True))).area, 'exist gap',p.difference(land[j].union(rng(j,False))).area)
 print('width',np.round([w for w in [st[j]['tread'][0]['y'],st[j]['tread'][26]['y'],st[j]['tread'][52]['y']]],3))
print('new',[(k,round(q.area,4))for k,q in obs(deck.difference(cap).buffer(-.003),15.21,23.2).items()])
print('margins',min(walking.distance(box(x-.74,z-.74,x+.74,z+.74))for x,z,d in seats))
for j in (0,1):
 p=alt[j]
 for key in ['switchback tread 42','switchback tread 52','upper arrival landing']:
  q=hull(p[key])
  data['tests'].append([j+1,key,*(round(q.intersection(h).area,5)for h in [ceil,up,slab,under])])
 print('opening',data['tests'][-3:])
for x in tableXs:
 for y in [-1,1]:
  a0=np.array([x+4.8*y,11.56])
  for j in (0,1):
   path=LineString([a0,[a0[0],6.64],*(to1 if not j else to2).coords])
   tail=[*path.coords,((fx(7.3) if not j else -34.411),(-8 if not j else 5.579))]
   l=LineString(tail).length
   data['links'].append([x,y,j+1,list(path.coords),l,l+fd[j][1]])
for a0 in u['upper']:
 data['routes'].append([a0['origin'],a0['check']['breaks'][:2],a0['span'],a0['foot']])
print('routes',[(x,y,j,round(l,1))for x,y,j,_,d,l in data['links']])
print('floor info',[(row['gross'],row['core'],row['service'],row['net'],row['pct'])for row in rd(g.v/'b1/Floors.json') if row['name']=='Southern'])
print('stairs', [(k,len(h))for k,h in enumerate(alt)])
q=np.vstack([qq for n,qq in parts.items() if n.endswith('hanger 242')])+np.array([*vrod[:1],0,vrod[1]])
print('move',[(n,g.sat(q,h))for n,h in alt[0].items() if hull(h).distance(hull(q))<.005],hull(q).distance(deckAll))
print('data',[(j, [int(v)for v in np.unique(K[hit(*q0.bounds,1.23,14.0)])])for j,q0 in enumerate(columns[:1])])
save(out/'Measurements.json',data)
