from reach import *
import zipfile,hashlib,struct,shutil
def writer(n,d): (out6/n).write_text(json.dumps(d,indent=2,allow_nan=False),encoding='utf8')
def outline(p):return list(p.exterior.coords)
def coord(p):return list(p.coords)
test=json.loads((t6/'route.json').read_text())
walks=pickle.loads((t6/'walks.pkl').read_bytes())
assert len(walks)==8 and all(all(q is not None for q in ls) for ls in walks.values())
assert all(z['uncovered']<.0001 for z in test)
for j,(nm,p0)in enumerate(cases):
 test[j].update(localXZft=coord(p0),siteXZft=[world(pp).tolist()for pp in p0.coords])
results=dict(study='S015 Northern Cluster / C.1b / proposal for review',brief='002',checkpoint='494e541dbec81d84399edc7e406ade03187a400c',source=str(Path(g.model).relative_to(Path.cwd())if Path(g.model).is_absolute() else g.model),inputSha256=sha(g.model),sourceTriangles=len(T),registration=dict(unit='ft',originXYZ=O.tolist(),axesXYZ=A.tolist(),convention='siteXYZ = localXYZ @ axesXYZ + originXYZ. GLB positions in metres, Y vertical.',siteName='Southern / 9071c4ff',presentation='S015 / Northern Cluster'),stairs=[dict(id='F'+str(a.j+1),riseCounts=a.count,goingFt=pitch,finishYft=a.h,startXZandSign=a.rows,restsXZ=[outline(v)for v in a.p],openingXZ=outline(a.hole),cutEnvelopeXZ=outline(a.cut),soffitRemovalSF=a.cut.intersection(ceil).area,finishRemovalSF=a.hole.intersection(up).area,slabOverlapSF=a.hole.intersection(under.union(slab)).area,limitingHeadroomInches=12*(24.985-(F+(1+1.91/pitch)*rises[1])))for a in stairs],studio=dict(boundaryXZ=outline(deck),grossSF=deck.area,chairCenters=[v[:2] for v in sit6],deskXZ=[outline(v)for v in desks],pullbackXZ=[outline(v)for v in pulled],postsXZ=posts6,framingXZ=bars6),lift=dict(shaftXZ=outline(shaft),cabXZ=outline(car),lobbyXZ=outline(lobby),upperStopPending=True),conditionalOnly=dict(gateBoxXZ=outline(gate),cutYft=[30.66,38.44],trialStripXZ=outline(via)),routes=test,routeNotes='Swept radius 1.5 ft. S2 low strip remains for detailing. Crossing intersects original return with wall preserved. Alternative through-routes are conditional. No use as a code or accessibility certification.',inspectionWalks=[dict(point=j+1,stair=k+1,conditional=bool(q.intersects(gate)),localXZ=coord(q),floorFt=q.length,stairFt=climb(stairs[k],True),doorApproachFt=gnd[k].length,totalFt=q.length+climb(stairs[k],True)+gnd[k].length)for j,qq in walks.items()for k,q in enumerate(qq)])
assert abs(np.linalg.det(A)-1)<1e-6
writer('S015-C1-Measures.json',results)
raw=(out6/'S015-C1-Coordination.glb').read_bytes()
sz=struct.unpack_from('<I',raw,12)[0]
data6=json.loads(raw[20:20+sz]);binary=memoryview(raw)[28+sz:]
def sceneFile(j):
 glb=json.loads(raw[20:20+sz]);sc=glb['scenes'][j]
 keep=sc['nodes'];glb['scenes']=[dict(name=sc['name'],nodes=list(range(len(keep))))];glb['scene']=0
 glb['asset']['extras']['scope']=sc['name']+' / review only. No change adopted.'
 pack=bytearray()
 for name in ['nodes','meshes','materials']:glb[name]=[glb[name][k]for k in keep]
 glb['accessors']=[];glb['bufferViews']=[]
 for i,node in enumerate(glb['nodes']):
  node['mesh']=i;prim=glb['meshes'][i]['primitives'][0];prim['material']=i
  for typ in ['POSITION','NORMAL']:
   acc=data6['accessors'][prim['attributes'][typ]].copy()
   view=data6['bufferViews'][acc['bufferView']].copy()
   start=view['byteOffset'];view['byteOffset']=len(pack)
   pack.extend(binary[start:start+view['byteLength']])
   acc['bufferView']=len(glb['bufferViews']);glb['bufferViews'].append(view)
   prim['attributes'][typ]=len(glb['accessors']);glb['accessors'].append(acc)
 glb['buffers']=[dict(byteLength=len(pack))]
 head=json.dumps(glb).encode();head+=b' '*(-len(head)%4)
 return struct.pack('<4s4I',b'glTF',2,28+len(head)+len(pack),len(head),0x4e4f534a)+head+struct.pack('<II',len(pack),0x004e4942)+pack
with zipfile.ZipFile(out6/'S015-C1-Views.zip','w',zipfile.ZIP_DEFLATED,compresslevel=4)as zz:
 for j,nm in enumerate(['01-Cutaway','02-Intact-Wall','03-Conditional-Passage']):
  val=sceneFile(j);zz.writestr(nm+'.glb',val);(t6/(nm+'.glb')).write_bytes(val)
 zz.writestr('Readme.txt','S015 / Northern Cluster / C.1b / proposals only. Open one GLB at a time. 01 is the isolated cutaway. 02 retains the original wall. 03 requires approval for a crossover through the wall. The building geometry shares one local frame. Registration is embedded in asset.extras in metres. See technical pages 4 and 6-10. No verified independent exits or approval of accessible service.')
for p in out6.glob('*.zip'):
 with zipfile.ZipFile(p)as z:assert z.testzip() is None
for p in out6.glob('*.pdf'):
 doc=fitz.open(p);print(p.name,len(doc))
 for j,pg in enumerate(doc):
  txt6=[q for blk in pg.get_text('dict',flags=0)['blocks']for ll in blk['lines']for q in ll['spans']if q['text'].strip()]
  for n,row in enumerate(txt6):
   rp=fitz.Rect(row['bbox']);assert pg.rect.contains(rp)
   for prior6 in txt6[:n]:
    area=rp&fitz.Rect(prior6['bbox'])
    if area.width>1.0 and area.height>min(row['size'],prior6['size'])*.32:print('check',j+1,row['text'][:16],prior6['text'][:16])
print('verification',len(walks),len(test),results['stairs'][0]['limitingHeadroomInches'])
