from pathlib import Path
import numpy as np,struct,pymupdf as f,shapely as sh,json,math,zipfile,re,hashlib
t=Path('tmp/s015-north-proof');v=Path('public/architectural-articulation/production-3.2/v1');out=t/'review';approved=Path("reports/S015-Stair-Review")
rd=lambda f:json.loads(f.read_bytes())
d=f.open(out/'S015-Northern-Cluster-Boards.pdf');ref=f.open(t/'input'/'S015-Northern-Cluster-Boards.pdf')
for j in range(3):
 p=d[j];q=ref[j];assert p.get_drawings()==q.get_drawings()
 def spans(pg):return sorted([(s['text'],s['color'],s['font'],s['size'],*s['origin']) for b in pg.get_text('dict',flags=0)['blocks']for l in b['lines']for s in l['spans']])
 s1,s2=spans(p),spans(q);assert [r[:4]for r in s1]==[r[:4]for r in s2]
 diff=np.max(np.abs(np.array([r[4:]for r in s1])-np.array([r[4:]for r in s2])),axis=0)
 print('page',j+1,'offset',diff)
 assert np.max(diff)<.5
 assert 'SOUTHERN' not in p.get_text().upper()
 assert [a['digest']for a in p.get_image_info(hashes=True)]==[a['digest']for a in q.get_image_info(hashes=True)]
 for pg in (p,*[f.open(t/f'test/S015/test0{j+1}{fmt}.pdf')[0]for fmt in ('idml','indd')]):
  assert 'NORTHERN' in pg.get_text().upper()and 'SOUTHERN' not in pg.get_text().upper()
  def has(w,h=None):return any(abs(rect.width-w)<.05 and (h is None or abs(rect.height-h)<.05)for rect in rs)
  rs=[a['rect']for a in pg.get_drawings()]
  if j==0:assert has(768.6) and has(16.56,68.4) and has(360,4)
  if j==1:assert has(576.45,13.5) and has(270,4)
buf=(approved/'S015-Stair-Study.glb').read_bytes();n=struct.unpack_from('<I',buf,12)[0];doc=json.loads(buf[20:20+n])
m=doc['asset']['extras']['localMetresToSource'];A=np.array([m[k+'Axis']for k in 'xyz']);O=np.array(m['origin'])
def acc(n):
 prim=doc['meshes'][n]['primitives'][0];acc=doc['accessors'][prim['attributes']['POSITION']];v=doc['bufferViews'][acc['bufferView']]
 pt=np.frombuffer(buf,'<f4',acc['count']*3,28+globals()['n']+v['byteOffset']).reshape(-1,3)
 return ((pt@A+O)/.3048).reshape(-1,3,3)
tri=np.vstack([acc(j)for j,node in enumerate(doc['nodes'])if node['name']in ['F1 / platform 2','F2 / platform 2','Option / two-table studio']])
geom=sh.union_all(sh.polygons(tri[np.max(np.abs(tri[:,:,1]-16.197),1)<.0002][:,:,[0,2]]))
print('GLB ft',geom.area,geom.bounds)
for j in range(2):
 path=next(q for q in d[j].get_drawings()if q['fill'] and abs(q['fill'][0]-.839)<.002 and len(q['items'])>105 and (q['rect'].x1<419 if not j else q['rect'].x0>1250))
 xy=np.array([tuple(h[1]) for h in path['items']if h[0]=='l'])
 if not j:
  xx=1210+(146+(xy[:,1]-153)*170/55-397)*55/72;zz=-2140-(37+(xy[:,0]-36)*170/55-590)*55/72
 else:xx=1167+(xy[:,0]-1405)/1.2;zz=-2415+(xy[:,1]-257)/1.2
 g=sh.Polygon(np.c_[xx,zz]).buffer(0)
 print('key',j,g.bounds,g.area,g.symmetric_difference(geom).area,g.hausdorff_distance(geom))
 print('components',[(z.area, len(z.interiors),[sh.Polygon(int0).area for int0 in z.interiors][:6])for z in sh.get_parts(geom)][:5])
 print('seam local',[(np.asarray(sh.Polygon(b0).centroid.coords[0])-O[::2]/.3048)@A[::2,::2].T for b0 in max(sh.get_parts(geom),key=lambda p:p.area).interiors])
 print('registered',[(k,g.covered_by(geom.buffer(k)),geom.covered_by(g.buffer(k))) for k in [.005,.01,.02]])
 print('outer',sh.Polygon(max(sh.get_parts(geom),key=lambda p:p.area).exterior).hausdorff_distance(g))
 print('buffer',g.difference(geom.buffer(.002)).area,geom.difference(g.buffer(.002)).area)
 print('largest sliver',[(h.area,h.bounds)for h in sorted(sh.get_parts(g.symmetric_difference(geom)),key=lambda a:-a.area)[:2]])
 print('raw',geom.geom_type,len(sh.get_parts(geom)),g.geom_type,len(sh.get_parts(g)))
 print('max extent error',np.max(np.abs(np.subtract(g.bounds,geom.bounds))))
 def closed(p):return p.buffer(.001).buffer(-.001)
 print('exterior check',closed(g).hausdorff_distance(closed(geom)))
 assert g.symmetric_difference(geom).area<.1 and np.max(np.abs(np.subtract(g.bounds,geom.bounds)))<.001
b=rd(v/'b1/Site.json');p=np.array(b['positions']).reshape(-1,3)[:,[0,2]]*[1,-1];site=sh.union_all(sh.polygons(p[np.array(b['indices']).reshape(-1,3)]))
print('site',site.bounds)
parcel=rd(t/'parcel.json');assert parcel['spatialReference']['wkid']==4326
q=np.array(parcel['features'][0]['geometry']['rings'][0]);phi=math.radians(q[:,1].mean());e2=.00669437999;a=6378137.;n0=a/math.sqrt(1-e2*math.sin(phi)**2)
q=np.deg2rad(q-q[3])*[n0*math.cos(phi),n0*(1-e2)/(1-e2*math.sin(phi)**2)]/.3048
print('county',q[0],q[7],np.ptp(q,axis=0))
print('model',p[np.argmin(p[:,1])],p[np.argmin(p[:,0])])
for h in [q[7],p[np.argmin(p[:,0])]-p[np.argmin(p[:,1])]]:print('west of vertical',math.degrees(math.atan2(-h[0],h[1])))
for filename,sha in rd(t/'protected.json').items():assert hashlib.sha256(Path(filename).read_bytes()).hexdigest()==sha
print('preserved',len(rd(t/'protected.json')))
