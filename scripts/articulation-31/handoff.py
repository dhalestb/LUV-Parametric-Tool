from packet import *
from review import coordination, standards
from pypdf import PdfReader
import gzip, re, sys
def digest(f):return hashlib.sha256(Path(f).read_bytes()).hexdigest()
checks=read('Site-checks')
assert len(checks['bands'])==6 and not any(r['totalExcessFt3'] or r['openSurfaceExcessFt2'] for r in checks['bands'])
assert all(r['complete'] for r in read('Cameras')['tracks'] if r['kind']!='cinematic')
for f,n,w,h in [('Interface',26,22,11),('Ground',1,44,22),('Ground-tiles',4,22,11),('Posters',3,18,18),('Exchange-court',1,22,11)]:
 pp=PdfReader(f+'.pdf').pages
 assert len(pp)==n and all((v.mediabox.width,v.mediabox.height)==(w*72,h*72) for v in pp)
def link(f,title):
 assert Path(f).exists(),f
 return '<a href="'+f+'">'+title+'</a>'
def links(a):return ' '.join(link(f,t) for f,t in a)
def pack(id):
 d=read(id);rh=read(id+'-rhino');m=id+'.3dm';gl=id+'.glb'
 assert digest(gl)==d['sha256'] and digest(m)==rh['sha256'] and rh['invalid']==0 and rh['maxError']<.003
 with gzip.open(id+'.obj.gz','rb') as stream:
  nf=sum(1 for t in stream if t.startswith(b'f '))
 assert nf==d['triangles'],(nf,d['triangles'])
 print(id,nf,rh['objects'])
 return {'triangles':nf,'objects':rh['objects'],'parent':d['parent'],'sourceGeometry':d['sourceGeometry'],'bounds':rh['worldBounds'],'maxErrorFeet':rh['maxError'],'invalidObjects':rh['invalid']}
coordination();standards()
evidence={}
intro="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The Interface | Drawing and model index</title><style>
*{box-sizing:border-box}body{background:#000000;color:#F7F6F5;font:17px/1.52 Arial;margin:0 auto;padding:4vw;max-width:1250px}h1,h2{letter-spacing:-.04em;line-height:1.08}h1{font-size:clamp(45px,7vw,85px);margin:.3em 0}h2{font-size:32px}p{max-width:78ch;color:#B9BEC6}small{font-size:13px;letter-spacing:.14em;color:#D6AD4F}a{display:inline-block;padding:6px 9px;color:#9BD5E4;text-decoration:underline;text-underline-offset:4px}a:hover,a:focus{color:white}article,section{border-top:1px solid #095775;padding:2em 0}article{display:grid;grid-template-columns:42% 1fr;gap:2em}img{width:100%;height:auto}article h2{margin:10px 0}b{color:#D6AD4F}details{margin-top:1em}summary{cursor:pointer;color:#F7F6F5}@media(max-width:780px){article{display:block}}</style><main>
<small>MIAMI INNOVATION EXCHANGE &nbsp; / &nbsp; PRODUCTION 3.1</small><h1>The Interface</h1>
<p>One Herald Plaza · Architectural review</p><a href="/site-development?workspace=articulation&amp;review=coordination#architectural-articulation">Open the 3D Preview ↗</a><section><h2>Drawings and print files</h2>"""
R['files']=[dict(file=f,caption=c) for f,c in [('Interface.pdf','Complete drawing set'),('Exchange-court.pdf','Shared court and fire truck turn'),('Exchange-court.json','Court geometry and vehicle samples'),('Ground.pdf','Full ground floor at 1/20 inch per foot'),('Ground-tiles.pdf','Ground floor on four 22 × 11 sheets'),('Posters.pdf','Three 18-inch posters'),('Coordination.html','Floor inventory, egress and studies'),('Standards.html','Graphic standards and validation'),('Openings.json','Opening proposals'),('Structure.png','Structure'),('Landscape.png','Landscape'),('Systems.png','Sectors')]]
for v in V:
 for ext in ['interior.png','exterior.png','axon.png','model.zip']:
  R['files'].append(dict(file=v['id']+'-'+ext,caption=v['id']+' · '+ext.split('.')[0],building=v['n']))
Path('Review.json').write_text(json.dumps(R,ensure_ascii=False),encoding='utf-8')
page=intro+links([('Interface.pdf','26 sheets · 22 × 11 in'),('Ground.pdf','Ground · 44 × 22 in'),('Ground-tiles.pdf','Four ground tiles · 22 × 11 in'),('Exchange-court.pdf','Exchange court and vehicle paths'),('Posters.pdf','Three posters · 18 × 18 in')])
page+='<p><b>Shared exchange court</b> · See sheets 03, 05 and 09 for the planted step connections, flush crossing and 26 ft fire and service drive. The gold fire exits correspond to sheets 10 and 11. The court is a drawing option. The model views below show the earlier landscape.</p>'
page+=links([('Coordination.html','Ground, cores and egress'),('Standards.html','Graphic standards'),('Openings.json','Opening coordinates'),('Exchange-court.json','Court geometry and vehicle samples')])
page+='<p>Print ground sheets at 100% without fitting. The scale bar must measure 5 inches for 100 feet. Assemble the tiles in reading order, two across and two down.</p><img alt="Two retained waterfront buildings and exchange court" src="Exchange.png"></section><section><h2>One site, two buildings</h2>'
page+=links([('Miami-site.glb','Site with Miami context'),('Campus.glb','Both buildings and landscape'),('Campus.obj.gz','Combined OBJ (gzip)'),('Miami.mtl','Material library'),('Cameras.json','Camera paths'),('Systems.png','Program'),('Landscape.png','Landscape'),('Structure.png','Structure'),('Site-checks.json','Height and camera checks')])
page+='<p>Unpack each OBJ and keep Miami.mtl beside it. Rhino files use feet and Z up. OBJ uses feet and Y up. GLB uses a metre conversion at the root. Site geometry is unchanged in the source archives.</p>'
for n in B:
 evidence[n]=pack(n)
 page+='<h3>'+n+' · '+read(n)['parent'][:8]+'</h3>'+links([(n+ext,label) for ext,label in [('.3dm','Rhino'),('.glb','GLB'),('.obj.gz','OBJ (gzip)'),('.json','World coordinates'),('-measure.json','Routes and floor evidence'),('-audit.json','Returns and roofs'),('-organization.json','Inventory and areas'),('-access.json','Access checks'),('-rhino.json','Rhino checks')]])
page+='</section>'
for i,v in enumerate(V):
 id=v['id'];evidence[id]=pack(id)
 st=read(id+'-assembly')
 if '--drawings-only' not in sys.argv:
  with zipfile.ZipFile(id+'-model.zip','w',compression=zipfile.ZIP_DEFLATED) as arc:
   for file in [id+'-shell.stl',id+'-joinery.stl',id+'-furniture.stl']:
    b=Path(file).read_bytes();count=struct.unpack_from('<I',b,80)[0];assert len(b)==84+50*count and count
    arc.write(file)
   for file in [id+'-assembly.json',id+'.3dm',id+'.glb',id+'.json',id+'.obj.gz','Miami.mtl',id+'-rhino.json']:arc.write(file)
   arc.writestr('Assembly.txt',f"""THE INTERFACE   /   {id}
Scale 1:{v['scale']}. Bounding crop {st['dimensions'][0]:.1f} by {st['dimensions'][1]:.1f} mm.
The three STL layers share one local origin. Import as one assembly, millimetres, Z up. Keep the relative coordinates. Mount on a trimmed base to the plan dimensions. Start with shell. Fit joinery as a separate lift-out where possible and add furniture last.
Use the full-size Rhino model to prepare cuts and thicken fragile edges to suit fabrication. The scale layers omit planting, fine lighting and small fittings. They are design geometry and still require manifold union, support, wall and print-bed checks before fabrication. The terrain and adjacent contexts are separate.
Rhino, GLB and compressed OBJ preserve full-size locations. Extract OBJ in the same folder as Miami.mtl. World dimensions in feet with Y up for OBJ. Rhino axes X, -Z, Y in feet. GLB root is scaled to metres.
{len(v['exceptions'])} clipped non-solid foliage objects omitted at crop boundary. Original forms remain unchanged.
""")
 with zipfile.ZipFile(id+'-model.zip') as test:assert test.testzip()==None
 page+=f'<article><div><img alt="{id} axonometric" src="{id}-axon.png"></div><div><small>{v["type"].upper()} &nbsp; / &nbsp; {id}</small><h2>{v["name"]}</h2><p>{titles[i][1]}</p>'
 page+=links([(id+ext,label) for ext,label in [('.3dm','Rhino'),('.glb','GLB'),('.obj.gz','OBJ (gzip)'),('-model.zip','Physical model 1:'+str(v['scale'])),('.json','Boundary and fittings'),('-interior.png','Interior'),('-exterior.png','Exterior')]])
 page+='<details><summary>Performance and source comparisons</summary>'
 for stage in ['saved','prior','developed','furnished']:
  f=id+'-'+stage+'-evaluation';q=read(f);assert all(q[d]['centralized']==None for d in ('published','refined'))
  page+=link(f+'.json',stage.title())
 page+='</details></div></article>'
page+='<section><h2>Decisions before production</h2><p><b>Architectural review remains open.</b> Confirm gathering spaces floor by floor. The six height bands passed geometric testing. Eight proposals reach exterior landings from selected occupied points. Five bay samples remain unlinked. Remote alternatives, stair connections, door approval and onward public discharge remain open. All six measured floor envelopes fall short of the core target. No fire, accessibility, laboratory or structural approval is implied.</p><p>The physical sets contain separate scaled layers. Join, thicken, support and verify each assembly before printing. Four boundary palm meshes are excluded from the S015 cut only.</p>'
page+='<h3>Review sequence</h3><p>Use the site approach and bay panorama first. Follow the exchange court, upper banks and planted decks. For each detailed study select the lower approach, the internal stair, then the upper approach. The 35 tracks are separate takes. Transitions between takes have not been tested as a single continuous route.</p>'
page+='<p>Production 3 preservation checkpoint<br><code>2cd06dcfd72d3162774be5094bedbcd45fdc9d67</code></p><a href="Verification.json">Verification and checksums</a></section></main></html>'
Path('Report.html').write_text(page,encoding='utf8')
files=[f for f in Path('.').iterdir() if f.name!='Verification.json' and (f.name in ('Exchange-court.json','Openings.json') or f.suffix in ['.zip','.glb','.gz','.3dm','.pdf','.stl','.mtl']) and not f.name.endswith(('-shell.glb','-profiles.json.gz'))]
Path('Verification.json').write_text(json.dumps(dict(models=evidence,files={f.name:digest(f) for f in files},tracks=len(read('Cameras')['tracks']),checks=checks),indent=2))
print('Handoff verified',len(files))
