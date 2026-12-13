"""Publish the 3.1 review records from the same schedules and evidence that drive the sheets."""
from packet import *
import re
from pypdf import PdfReader
from html import escape
base=D.parents[1]/'production-3'/'v1'
def table(headers,rows):
 def value(x):return f'{x:,.2f}' if isinstance(x,float) else escape(str(x))
 return '<div class="scroll"><table><tr>'+''.join('<th>'+escape(x)+'</th>' for x in headers.split('|'))+'</tr>'+''.join('<tr>'+''.join('<td>'+value(x)+'</td>' for x in row)+'</tr>' for row in rows)+'</table></div>'
def shell(name):
 return f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The Interface / {name}</title>
 <style>body{{max-width:1200px;margin:0 auto;padding:4vw;background:{K};color:{W};font:16px/1.5 Arial}}h1{{font-size:clamp(38px,5vw,72px);line-height:1.06;letter-spacing:-.04em}}h2{{border-top:1px solid {line};padding-top:1.25em;margin-top:2em}}h3,small,b{{color:{G}}}a{{color:{ice};margin-right:18px}}p{{max-width:86ch;color:{L}}}table{{width:100%;border-collapse:collapse;line-height:1.35}}th,td{{text-align:left;padding:.65em;border-bottom:1px solid {line};vertical-align:top;font-size:14px}}th{{color:{ice}}}td:first-child{{color:{W};white-space:nowrap}}.scroll{{overflow-x:auto;margin-bottom:30px}}img{{width:100%;max-height:540px;object-fit:contain}}code{{overflow-wrap:anywhere}}i{{display:inline-block;width:45px;height:19px;vertical-align:middle;margin-right:14px}}</style>
 <main><small>THE INTERFACE &nbsp; / &nbsp; PRODUCTION 3.1</small><h1>{name}</h1>
 <nav><a href="Report.html">Model index</a><a href="Interface.pdf">26 drawings</a><a href="Coordination.html">Architecture</a><a href="Standards.html">Graphic standards</a></nav>"""
def archived(n):
 return json.loads((base/(n+'.json')).read_text('utf8'))
def coord(p):return ' / '.join(f'{t:.3f}' for t in p)
def mapgrade(m,a):
 pts=m['polygon'];x0=min(p[0] for p in pts)-4;z0=max(p[1] for p in pts)+4
 w=max(p[0] for p in pts)-x0+4;h=z0-min(p[1] for p in pts)+4
 def chain(points):return ' '.join(f'{x-x0:.2f},{z0-z:.2f}' for x,z in points)
 svg=f'<svg width="100%" height="420" viewBox="0 0 {w} {h}" role="img" aria-label="Unassigned plan-layer samples, north up"><polygon points="{chain(pts)}" fill="{ink}" stroke="{L}" stroke-width=".55"/>'
 for r in m['regions']:
  if r['level']>2:continue
  for ring in r['footprint']:svg+=f'<polygon points="{chain(ring)}" fill="none" stroke="{blue}" stroke-width=".45"/>'
 colors={'covered bearing':G,'exposed bearing':ice,'restricted clearance':cyan,'no grade support':K}
 for k,ps in a['groups'].items():
  path=''.join(f'M{x-x0-.92:.1f} {z0-z-.92:.1f}h1.84v1.84h-1.84Z' for x,z in ps)
  svg+=f'<path d="{path}" fill="{colors[k]}"/>'
 return '<details><summary>Inspect the remaining area · north up</summary>'+svg+'</svg><p>Gold marks potential covered support, aqua marks exposed support, cyan marks low clearance and black marks gaps. Thin blue outlines show the neighboring scheduled uses.</p></details>'
def coordination():
 page=shell('Ground, access and study review')+"""<p>One Herald Plaza · Client C, Waterfront Work-Leisure Workplace. Plan for 400–500 on a workday and about 800 at the evening peak. About 1,500 badge holders and visitors use the site over time. Event loading, simultaneous room populations and required door widths remain to be established.</p>
 <p><a href="#Northern">Northern</a><a href="#Southern">Southern</a><a href="#openings">Opening proposals</a><a href="#performance">Three studies</a><a href="#register">Review register</a></p>
 <img src="Exchange.png" alt="Combined axonometric of the two waterfront buildings">
 <h2>Ground and core strategy</h2>
 <p>The work galleries have interior vertical circulation. The upper planted decks stay outside. Visitors use the court and the top of the terraced banks. Keep these paths on the original steps, without a separate bridge over the planting. Lower seating pockets face the gardens. The stepped areas count as outdoor gathering space. The open space beneath the Northern polygonal room stays clear. The suspended room retains its two inherited supports. Its access, load path and protected escape still need coordination.</p>
 <p>Use the measured ground and mezzanine slab contours for the plate. Intersect the upper gallery floor with the enclosed roof to exclude the gardens. Core is the clipped union of lift footprints and stair flights, landings and sills. WC, equipment and risers remain separate. Net is the scheduled program within that envelope after core and service deductions. A reserve would displace some of that program. No reserve contributes to the percentage. Structural piers, planter edges and the unprotected walks receive no independent credit.</p>
 <p>The low target is 20% of each gross floor, the high target 30%. No measured floor reaches 20%. Study rated stairs at the interior landings, consolidate chases against existing service bays and coordinate the slab trimmers. Avoid filling the open room surround, the atrium or the exterior galleries. No independent gross total is assigned to the irregular threshold or suspended room. Reported areas are in ft² and dimensions in feet.</p>"""
 records={};records['note']='World X / Z in feet, Y up. Street extensions are unverified concepts only.'
 for n,m,q in zip(B,M,Q):
  old=archived(n)
  assert all(m[k]==old[k] for k in ['sourceGeometry','archive','parent','scale','datum','polygon','bands'])
  assert [t['cap'] for t in m['bands']]==[60,40,20]
  assert hashlib.sha256((D.parents[2]/'approved-miami-clusters'/(m['parent'][:8]+'.json.gz')).read_bytes()).hexdigest()==m['archive']
  o=O[n];a=q['routes'];records[n]=a['records']
  page+=f'<h2 id="{n}">{n} · {m["parent"][:8]}</h2><p>World coordinates, source checksum, scale and 60 / 40 / 20 ft contours match Production 3. Base elevation {m["datum"]:.4f} ft. Original archive SHA-256 <code>{m["archive"]}</code></p>'
  page+=table('Inherited type|Territory|Projected|Intent',[[v['name'],v['territory'],v['projected'],v['use']] for v in o['features']])
  page+=f"<p>{o['unclaimed']:,.0f} ft² of the site polygon lies outside the union of the traced plan layers. These projections include overhead elements. The balance includes recesses, thresholds and unverified surfaces. It is excluded from interior area and pedestrian capacity. Keep gaps around the Southern sequential walls under review.</p>"
  g=read(n+'-grade')
  page+=mapgrade(m,g)
  page+=table('Unassigned plan sample|Area estimate in ft²|Treatment',[[key,g['estimated'].get(key,0),reason] for key,reason in [('covered bearing','Test access, drainage and overhead support before assigning a buffer or passage.'),('exposed bearing','Keep open to the exterior. Verify surface continuity before routing pedestrians.'),('restricted clearance','Hold as a wall base or service edge. No public circulation.'),('no grade support','Keep the open gap or irregular letter recess. No floor counted.')]])
  page+='<p>Two-foot grid on the remaining projection. The first near-level face from Y +2.50 to +0.37 is a candidate bearing. Vertical clearance alone cannot establish a floor or usable interior. In particular, a gallery projection may include its external apron. Sample areas differ slightly from polygon areas.</p>'
  page+=table('Actual cut Y|Retained intersections, ft|Glass intersections, ft',[[r['y'],r['lengths']['retained'],r['lengths']['glass']] for r in g['sliceLengths']])
  page+=f'<p>The +5.45 cut misses low geometry and part of the irregular edge. Sheet 05 uses +5.015 through the gallery and +5.45 elsewhere, with +2.62 as a gray projection. These are mesh intersection lengths, not wall quantities. A dashed trace distinguishes the overhead room. <a href="{n}-grade.json">Ground probe locations</a></p>'
  if m.get('arrival'):
   t=m['arrival']
   page+=f"<p><b>Southern arrival</b> · The {t['area']:.1f} ft² reception pocket includes a counter and gathering benches. The opening under {len(t['sources'])} source components needs review of {t['removedFt3']:.1f} ft³ of local relief and proposed transfers. Keep the upper volume open. The compressed sequence retains its original irregular edge. No continuous public route through that sequence is assumed.</p>"
  page+=table('Area|Floor Y|Program|Use|Covered ≥7 ft sample|Support',[[v['id'],v['level'],v['program'],v['use'],v.get('clearSample','—'),', '.join(v.get('modules',[])) or '—'] for v in o['items']])
  page+=table('Level|Y|Gross|Net|Actual core|Core %|Service|Reserve|Δ to 20%|Δ to 30%',[[v[k] for k in ['use','level','gross','net','core','pct','service','reserve','shortfall']]+[.30*v['gross']-v['core']] for v in o['floors']])
  r=o['review']
  page+=f"<h3>Weather line</h3><p>Reviewed {r['returns']} short returns. The opening register records {r['priorPanes']} existing panes and {r['infill']} infill panes before the doorway substitutions. Retain the long solid letter faces. No blanket curtain wall. Check each unpaired return and provide drainage and wind-rated connections before detailing. The deck stays open.</p>"
  page+=table('Return classification|Count',r['status'].items())
  if r['roofCheck']:
   h=r['roofCheck'];page+=f"<p>The restored roof top is +{h['top']:.3f} ft, {h['relative']:.2f} ft above datum. Subtraction against its source leaves {h['missingFt3']:.5f} ft³ residual. The earlier raised fit-out lids are excluded. This comparison does not certify seam closure or weather resistance.</p>"
  page+=f'<p><a href="{n}-audit.json">Every return and roof</a><a href="{n}-organization.json">Plan contours and ceiling review</a><a href="{n}-access.json">Sampled routes and stairs</a></p>'
 page+='<img src="Structure.png" alt="Vertical circulation and structure"><h2 id="openings">Opening proposals for approval</h2>'
 page+="""<p>Four access points per building. Positions below are threshold centers in X / Z. The separate drawing record contains original endpoints, approach and landing points, source panel identifiers, translations, angles in radians and site-link proposals. All changes are confined to this derivative. Panel shifts require architectural and structural sign-off.</p>
 <p>Three-foot-wide body sampled at intervals up to 0.38 ft, with five support checks across the width, a 0.29 ft local height tolerance and a 0.12 ft allowance at the feet. Head clearance tested to 7 ft. Every primary starts on a scheduled floor and passes through an open threshold onto 22 ft of exterior approach. Door leaves are in their open position. Swing arcs are proposals. The test does not model wheelchairs, crowds, the whole turn envelope or the moving leaf.</p>"""
 reasons={'N1':'Free the reception return beside the street walk.','N2':'Release the short panel beside finance and keep the inner turn clear.','N3':'Turn around the fixed work and replace a sill in the east technology bay.','N4':'Keep the court route from the design bay.','S1':'Recover the short street-side return in the fabrication hall.','S2':'Abandon the unsupported stair extension. Shift to the next short return and clear the equipment bay.','S3':'Move from the solid sequence to reception under the open stack. Check the transfer bearings.','S4':'Use the nearer infill at the finance threshold to the court.'}
 for n,q in zip(B,Q):
  a=q['routes'];rows=[]
  for r in a['records']:
   assert r['primary'] and r['insideProgram'] and not r['tests']
   panel=next((v for v in r['records'] if 'panel' in v),None)
   action='Whole return slides by '+coord(panel['translationXZ']) if panel else 'Outswing off the clear approach'
   rows.append([r['id'],r['zone'],coord(r['target']),r['y'],r['w'],r['original']['gap'],r['distance'],r['discharge'],action+'. '+reasons[r['id']]])
  page+='<h3>'+n+' · '+stats(a)+'</h3>'+table('Door|From|New X / Z|Y|Width|Old gap|Travel to door|Beyond|Proposal',rows)
  page+=table('Pair|Separation|149 ft screen',[[r['pair'],r['d'],'Meets distance only' if r['d']>=149 else 'Too close'] for r in a['pairs']])
  miss=[r['room']+' at '+coord(r['bay']) for r in a['samples'] if not r['options']]
  page+='<p>Unlinked bay samples · '+' · '.join(miss)+'. A bay search admits a reachable point within 10 ft in the same use polygon. The unsampled part from a desk to that point still needs verification. The longest tested first path to a door is below the 300 ft studio limit. Whole-floor travel remains unresolved.</p>'
  page+=table('Stair and lower point|Path length|Checked lower ties|Nearest sample gap',[[t['name']+' · '+coord(t['lower']),t['run'],', '.join(v['id'] for v in t['links'] if v and v['bottomChecked']) or 'Open',min(v['gap'] for v in t['links'] if v)] for t in a['stair']])
 page+='<p>Stair lengths describe modeled paths. Only the approach from the stair foot is tested for exit connectivity here. S1 and S2 share '+str(records['Southern'][0]['alternate']['common'])+' and '+str(records['Southern'][1]['alternate']['common'])+' ft respectively before the sampled paths split. They fail remoteness. No sampled bay demonstrates an independent, remote alternative within approximately 100 ft. Confirm stairs, ratings, stair widths, clear openings and exits from upper levels. Neither sprinklers nor the landscape walk establish safe exit capacity.</p>'
 page+='<p>Separate evening arrivals from delivery traffic at S1 and S2. Avoid routing visitors through the controlled suites. Check the slope, paving, door maneuvering space and onward sidewalk connection for each landing. Dotted extensions indicate a direction to the street only. Verify access rights and surveyed curb grades.</p><a href="Openings.json">Opening coordinates and proposed street ties</a>'
 page+='<h3>Exchange court and street connections</h3><p>Follow gold numbered doors on sheets 03 and 05 to the corresponding records on sheets 10 and 11. White routes stop at exterior landings. Dotted proposals continue beside the drive. The garden crossing serves the public walk. It carries no assigned exit capacity.</p><p>The <a href="Exchange-court.pdf">court plan</a> and <a href="Exchange-court.json">sampled vehicle paths</a> describe one unapproved layout. Review the street entrance, full vehicle movements and operating requirements with the fire department. The saved 3D model retains the earlier court.</p>'
 Path('Openings.json').write_text(json.dumps(records,indent=2),encoding='utf8')
 page+='<h2 id="performance">Three occupied sections</h2><p>Published and refined values appear side by side, always in that order. The four models share a world crop and the same approved evaluator versions. The fixed stage omits selected loose furniture. Some equipment remains part of its supporting assembly. The final stage includes the fitted furniture. These evaluations describe the whole crop. Centralized remains pending personal review on each floor.</p>'
 outcomes=['The clinical satellite supports dry review behind a glazed sample handoff. Maintain family privacy and an upper inspection bench. Sight and circulation activity both decline slightly against Production 3. Confirm secure access, hygiene and extraction before any controlled use.','A narrower critique table recovers much of the open field. The survey still finds much less covered tall space than the original. The refined score improves while the sampled fraction of sightlines falls. Protect the consultation return and keep the stair opening clear.','The low writable rail opens views on the mezzanine. The slot remains alongside the stair. Keep the huddle and upper forum separate candidates. N001 is a different forum reached along the floor. A stair by itself earns no evidence of a covered void.']
 for i,v in enumerate(V):
  id=v['id'];m=Q[B.index(v['n'])]['comparisons'][id]
  page+=f"<h3>{id} · {v['name']}</h3><p>{outcomes[i]}</p>"
  stages=['saved','prior','developed','furnished'];rows=[];physical=[]
  for stage in stages:
   e=read(id+'-'+stage+'-evaluation')
   assert e['versions']==read(id+'-saved-evaluation')['versions']
   assert all(e[method]['centralized'] is None for method in ['published','refined'])
   rows.append([stage]+[' / '.join(f"{e[method][key]:.1f}" for method in ['published','refined']) for key in ['openVolume','visuallyConnected','circulationActivated','verticallyIntegrated']]+['Pending'])
   for r in m[stage]:
    physical.append([stage]+[r[k] for k in ['level','continuous','volume','visible','tests','sightPct','links','double','reachable','approachQuadrants']])
  page+=table('Crop|OV|VC|CA|VI|CE',rows)+table('Stage|Y|Field ft²|Air ft³|Seen|Rays|Sight %|Links|Tall ft²|Reach ft²|Quadrants',physical)
  paired=read('Paired-sightlines')[id]
  page+=table('Matched floor Y|Eyes|Rays|Prior %|Now %|Opened|Obstructed',[[t['level'],len(t['eyes']),t['tests'],t['priorPct'],t['currentPct'],t['gained'],t['lost']] for t in paired])
  page+=f'<a href="{id}-furnished-evaluation.json">Focal proposals and evaluator versions</a><a href="{v["n"]}-measure.json">Floor evidence</a>'
 page+='<p><b>Paired sightlines</b> · For a second check, compare the same eye points from the intersection of the two furnished connected fields. Sample at 5.2 ft above each floor, through glass, between stations at least 6 ft apart. This controls for changes in station selection. Upper N072 loses some rays even as the lower critique room opens. N008 gains most upstairs. Retain the clinical screen at S015 despite its visibility cost. <a href="Paired-sightlines.json">Eyes, gained and lost rays</a></p>'
 page+="""<p>Two-foot floor samples inside the scheduled space measure the largest connected same-level field with 7 ft clearance and integrate its headroom. Test same-floor eye rays through glass. Sampling points change when furniture moves. Links count clear neighbors. Tall sums covered areas with 16 ft clearance. Reach is the connected area at the sampled focus. Quadrants count local approaches within 8–12 ft. These supplemental tests do not replace the published or refined calculations. Review any incidental roof fragments and candidate floors before grading.</p>
 <h2 id="register">Assignment 4 · Review register</h2>"""
 page+=table('Sheets|Review material|Still open',[
 ['01–04','Client C and L/U/V concept, site and selected fields','Client confirmation of event loads'],
 ['05–09','Composite cut, upper plans, sector, landscape, movement and massing projections','Survey garden transitions, grading and planted deck drainage'],
 ['10–11','Eight geometric approaches to exterior landings','Opening approvals, independent routes, protection, exit widths and public discharge'],
 ['12–13','Actual core and service areas, return and roof audit','Core target, protected stairs, transfer structure, cladding and weather seals'],
 ['14–25','Three studies, cuts, model views and four-stage evidence','Centralized decisions by floor, laboratory safety, detailing and physical proof'],
 ['26 · §2.4','Drawing register, 18-inch posters, scaled plan and physical kits','Fabricate, test web thickness and unions, confirm print colors and review camera transitions']])
 page+='<p>Three digital model kits are provided for fabrication. No physical object, finished film or engineering certification is included. Review the separate camera segments before joining them.</p></main></html>'
 Path('Coordination.html').write_text(page,encoding='utf8')
def standards():
 roles=['Cut edges, architecture and titles','Projection, context and captions','Glass and light overlays','Horizontal planes and visual relationships','Secondary evidence and spatial highlights','Principal qualifying fields','Occupied and planted fields','Supporting fields and low emphasis','Context and subdued backgrounds','Selection, movement and interfaces']
 assigned=['—','—','Biotechnology and healthcare','Finance and fintech','Technology and software','Manufacturing and robotics','Architecture, construction and real estate','Shared facilities','—','—']
 approved=set(pal['colors']+[K])
 scans={};styles=set()
 def record(name,colors):
  assert colors<=approved,(name,colors-approved)
  scans[name]=sorted(colors);styles.update(colors)
 for f in D.glob('*.png'):
  if f.stem.endswith(('-interior','-exterior')):continue
  with Image.open(f) as im:
   colors=im.convert('RGB').getcolors(256)
   assert colors,f
   record(f.name,{'#%02X%02X%02X'%rgb for _,rgb in colors})
 for name in ('Interface','Posters','Ground','Ground-tiles','Exchange-court'):
  sets=set();doc=PdfReader(name+'.pdf')
  for page in doc.pages:
   s=page.get_contents().get_data()
   for rgb in re.findall(rb'([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s+[rR][gG]\b',s):
    sets.add('#%02X%02X%02X'%tuple(round(255*float(t)) for t in rgb))
   if name=='Ground':
    assert len(re.findall(rb'\b72\s+11\s+re\b',s))==5
   if name=='Ground-tiles':
    assert re.search(rb'1\s+0\s+0\s+1\s+[-.0-9]+\s+[-.0-9]+\s+cm',s)
  assert {K,G,W}<=sets
  record(name+'.pdf',sets)
 assert styles==approved
 Path('Palette-audit.json').write_text(json.dumps(dict(palette=pal,verified=scans,excluded='Perspective images and material models'),indent=2),encoding='utf8')
 page=shell('Graphic standards')+'<p>Assignment 4 · digital sRGB reference. All ten approved colors were compared to the supplied values. The locally available Extended Colors.docx matches them. Black is the presentation ground.</p>'
 page+=table('Hex|RGB|Role|Program',[[c,' · '.join(str(int(c[j:j+2],16)) for j in [1,3,5]),roles[i],assigned[i]] for i,c in enumerate(pal['colors'])])
 for c in pal['colors']:page=page.replace('<td>'+c+'</td>',f'<td><i style="background:{c}"></i>{c}</td>')
 page+='<h2>Drawing conventions</h2><img src="Systems.png" alt="Program axonometric in the six blue tones">'
 page+=table('Evidence|Graphic meaning',[
 ['Architectural drawing','Black #000000 ground. Warm white cut, gray low projection, aqua glass. Blue program labels and boundary hatches stay on analytical views. Source letters retain their own identity.'],
 ['OV','Cyan identifies the largest continuous qualifying field. Gold preserves the secondary-field convention.'],
 ['VC','Blue identifies strong viewing positions. Gold marks eye positions and same-level rays.'],
 ['CA','Blue distinguishes movement support and openings. Gold traces approaches.'],
 ['VI','Cyan marks verified covered vertical air, excluding open sky.'],
 ['CE','Cyan marks proposed foci. Gold shows approaches. All grades await floor review.'],
 ['Landscape','Blue tonal fields and separate hatches distinguish outdoor planted areas and terraced walks. The crown walk is gold.'],
 ['Site and ground floor','Sheets 03 and 05 and the ground master use a shared graphic legend. Gold paths connect the steps. Gold crossbars mark proposed grade transitions. White arrows reach exterior landings at numbered fire exits. Aqua dots show proposed onward walks.'],
  ['Egress on sheets 10 and 11','Gold continuous lines mark tested primary legs. Aqua dashes show landings or local alternatives. Blue dots lead toward untested street links. Crosses show missing approaches.'],
 ['Core','Gold hatch for lift and stair projections, opposing blue hatch for services, gray for potential reserve.'],
 ['Exceptions','Natural colors remain in the six material perspectives and the Rhino, GLB and OBJ models. Screen smoothing and printer conversion may alter perceived colors.']])
 page+=f'<h2>Digital preflight</h2><p>Passed {len(scans)-5} analytical PNGs and five PDF vector color sets. Checked raw pixels and RGB paint commands at 8-bit precision. All ten swatches and black are present across the set. Print the ground plan at 100%. Its five 72-point rectangles span 5 inches for 100 ft. Match A1 to A2 above B1 and B2. Verify a physical proof before mounting.</p><a href="Palette-audit.json">Per-file readings</a></main></html>'
 Path('Standards.html').write_text(page,encoding='utf8')
if __name__=='__main__':coordination();standards()
