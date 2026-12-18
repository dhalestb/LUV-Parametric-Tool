from pathlib import Path
import sys,json,numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import source,glbio
from raster import node_raster
from PIL import Image,ImageDraw
d=source.OUT
out=d/'review'
out.mkdir(exist_ok=True)
read=lambda n:json.loads((d/(n+'.json')).read_bytes())
r=lambda n:json.loads((source.V31/(n+'.json')).read_bytes())
land=read('Landscape')
from html import escape
a=read('review/Areas');rules=read('review/Rules');foot=read('review/Footprints');site=a['site']
html="""<!doctype html><html lang="en"><meta charset="utf-8"><title>Exchange court | The Interface</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:4vw;max-width:1480px;background:#090d10;color:#f7f6f5;font:16px/1.52 Arial}main{max-width:1100px}a{color:#9bd5e4;text-underline-offset:4px}
header,nav,.pair{display:flex;gap:20px;align-items:center;flex-wrap:wrap}header{justify-content:space-between;border-bottom:1px solid #b9bec6;padding-bottom:14px}
h1{font-size:clamp(38px,6vw,88px);letter-spacing:-.05em;margin:.5em 0 .15em;line-height:1.02}
h2{border-top:1px solid #495057;padding-top:22px;margin:55px 0 14px;font-size:30px}h3{margin:30px 0 12px}
b,h3,small{color:#d6ad4f}p{max-width:95ch;color:#dce0e3}small{letter-spacing:.11em;text-transform:uppercase}
img{width:100%;display:block;margin:12px 0}.pair>*{flex:1 1 360px}.pair{align-items:start}figure{margin:0}figcaption{color:#b9bec6;font-size:14px}
section{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}
td,th{padding:10px 9px;text-align:right;border-bottom:1px solid #34444c;white-space:nowrap}td:first-child,th:first-child{text-align:left}th{color:#9bd5e4}tr:hover{background:#073c52}strong{color:#fff}
@media print{body{background:white;color:black}p,b,h3,a,small,th{color:#073c52}table{font-size:10px}tr,figure{break-inside:avoid}}
</style>
<header><small>The Interface &nbsp; / &nbsp; Miami Innovation Exchange</small><nav><a href="#walk">Route</a><a href="#area">Areas</a><a href="#rules">Rules</a><a href="#views">Matched views</a><a href="#files">Downloads</a></nav></header>
<h1>From crown to court</h1>
<p>Production 3.2 &nbsp; / &nbsp; Stage A coordination for review. The upper walks descend to a common terrace, cross the drive at grade and rise again. The two existing buildings keep their saved placements.</p>
<a href="05-court-axon.png"><img src="05-court-axon.webp" alt="Aerial view of the terraced court between the two buildings"></a>
<h2 id="walk">01 &nbsp; The crossing</h2>
<p>Two six-foot-wide stone stair runs follow the terminal banks. Ten 0.48 ft changes at each end take the route from +9.943 to +5.143 ft. The central walk steps down through +3.223 to +1.303 ft at the drive. Gold follows the revised walk between the crowns. The original 286.5 ft strip stays in place.</p>
<div class="pair"><figure><a href="A4-Stepped-Amphitheater-Site-Rule-Set-extension-plan.pdf"><img src="plan.webp" alt="Route and terraced landscape plan"></a><figcaption>Review plan · open the vector drawing for scale. Left is model north (−Z). The bay is below (+X). Cluster names follow the saved records.</figcaption></figure>
<div><h3>368.6 ft stepped walk</h3>
<p>The walk shifts between bollards at the drive. At the south edge (Z = −2139 ft), the centerline meets the pavement near X = 1133.5 ft, about 2.3 ft outside the drawn crossing. Coordinate the marking and kerb before fixing the route. The model adds a small infill at a tread seam and rails beside both flights. A 0.1 ft top-surface grid, sampled every 0.08 ft on 41 traces across four feet, found no step over 0.481 ft. The screen excludes foliage. It cannot certify headroom, edge protection or passability.</p>
<p>Two five-foot ramp lanes use two 24 ft runs at 8% with a 6 ft landing between runs. The end flats in the profiles are only 0.5 and up to 2.5 ft. Confirm adjoining landings and cross slopes. The crowns still require stairs. The rails are schematic, and the long return edges, terminal overlap, footing, drainage and guarding need design review.</p>
<p><a href="Walk.json">Sampled route</a> · <a href="Connections.json">Stair coordinates</a> · <a href="Approaches.json">Door approaches</a></p></div></div>
<p>Retain the 26 ft drive and 120 ft hammerhead provisionally. The 20 ft legs, 28 ft corner radii, 50 × 12 ft bay with tapers, two flush crossings and five rain gardens require swept-path and grading studies. The apron falls about 2.22 ft in 27 ft. Verify low points, runoff, loading, turning clearance and the exit to the public street. No access or fire approval is implied.</p>
<p>Door review covers N1–N4 and S1–S4. The removed court deck and canopy are absent from the active scene. The earlier S3 proposal crosses raised features up to +7.84 ft. N3, N4 and S4 cross grade changes. The extension does not cover the full onward paths. Resolve the S3 bypass, landing interfaces and independent discharge before relying on these routes.</p>
<h2 id="area">02 &nbsp; Measured areas</h2>
<p>One Herald Plaza · 246,390 ft² or 5.656 acres registered in the project. The site model supplies a working limit. A surveyed parcel and net legal buildable area remain unverified. The two programmed polygons cover 106,663.3 ft².</p>"""
def table(head,rows):
    def val(n):return f'{n:,.2f}' if isinstance(n,float) else escape(str(n))
    return '<section><table><thead><tr>'+''.join('<th>'+escape(k)+'</th>' for k in head.split('|'))+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+val(n)+'</td>' for n in row)+'</tr>' for row in rows)+'</tbody></table></section>'
names=['Northern','Southern']
def total(k):return sum(foot[n]['8'][k] for n in names)
html+=table('World plan · ft²|Allocation|Feature union¹|Whole mesh²|Outside amphitheater²|Beds|Beds within banks',[[n,a[n]['allocation'],a[n]['projected'],foot[n]['8']['wholeMesh'],foot[n]['8']['nonAmphitheater'],a[n]['garden'],a[n]['ampGarden']] for n in names])
html+=f"""<p>¹ The 3.1 floor and lobby feature union excluding the amphitheater is {site['projected']:,.1f} ft². ² A second check projects all developed building triangles except foliage onto a ⅛ ft grid. Removing the amphitheater mask leaves about {total('nonAmphitheater'):,.0f} ft² or {100*total('nonAmphitheater')/246390:.2f}% site coverage, with {246390-total('nonAmphitheater'):,.0f} ft² outside that projection. It includes overhangs, walks and open lobby structures. The full mesh covers {total('wholeMesh'):,.0f} ft² including outdoor banks. Neither figure establishes a regulated enclosed footprint.</p>
<p>Assignment 3 · Client C, Waterfront Work-Leisure Workplace. Plan for 400–500 daytime users and about 800 at the bay edge in the evening, 8 am to 10 pm. The broader access population is about 1,500. Keep morning work and evening gathering viable in the same workplace. The sector distribution below measures space, without assigning head counts to suites.</p>"""
for n in names:
    rec=a[n];floors=rec['floors']
    html+='<h3>'+n+' · floor envelopes (ft²)</h3>'
    html+=table('Floor|Y ft|Gross|Net program|Core|Core %|Gap to 20%|Service|Reserve¹|Other²',[[f[k] for k in 'use level gross net core pct shortfall service reserve other'.split()] for f in floors])
    html+=table('Typology|Territory|Share %|Saved plan|3.1 feature|L / U / V|Room Y (ft)|Enclosed³|Covered other³|Open sky³',[[f['title'],f['territory'],f['percent'],f['original'] or '—',f['projection'],' / '.join(str(f['letters'].get(i,0)) for i in 'LUV'), ' / '.join(str(y) for y in sorted(f['levels'])) or '—',*[f[k] if f['levels'] else '—' for k in ['enclosedSample','coveredOtherSample','skySample']]] for f in rec['types']])
    html+=table('Measured envelopes|Gross|Net program|Core|Service|Other',[[n]+[sum(f[k] for f in floors) for k in ('gross','net','core','service','other')]])
    html+=table('Net program|Biotech|Finance|Technology|Fabrication|Design|Shared',[[n]+[rec['program'].get(k,0) for k in 'biotech finance technology manufacturing design shared'.split()]])
    html+='<details><summary>Room allocations and return checks</summary>'+table('Room|Use|Y ft|Program ft²',[[f[k] for k in ('id','title','level','net')] for f in rec['regions']])+table('Gallery|Webs|Retained|Infill|Unpaired|Blocked',[[f[k] for k in ('level','webs','retained','new','noPair','blocked')] for f in rec['returns']])+'</details>'
rows=[f for n in names for f in a[n]['floors']]
html+=f"""<p>The six envelopes total {sum(f['gross'] for f in rows):,.1f} ft² gross and {sum(f['net'] for f in rows):,.1f} ft² net programmed. All six fall below the studio 20–30% core target. ¹ Reserve is a separate review overlay. ² Other is the remaining balance after net, services and cores. It includes unresolved circulation. ³ These are 3.1 room probes in ft². Covered other includes unenclosed and unconfirmed samples. Dashes indicate no comparable sample.</p>
<p>Floor unions exclude unverified gross enclosures, including the suspended N-12 finance room, Southern lobby suites and the 464.6 ft² open arrival zone. The 19,457.9 ft² of amphitheater territory includes planting and seating. Exterior circulation, sheltered areas and usable seating still need an occupancy survey. See <a href="Areas.json">floor and sector data</a> and <a href="Footprints.json">two-resolution projections</a>.</p>
<h3>Landscape and service areas · ft²</h3>"""
html+=table('Surface|Court|Seat 1|T1|Seat 2|T2|South ramp|North ramp|Strip',[['Plan',*land['strip']['areasFt2'].values(),283.918,283.496,11926.6]])
html+=table('Access|Apron|Drive|Turn|Service|Court crossing|Arrival crossing|Court paving|Rain gardens',[['Plan',1039.17,5380.41,2217.21,768.,572.17,416.,29920.30,1157.21]])
html+="""<p>The bank regions total 11,358.6 ft². The two ramp ribbons account for 567.414 of the 568.0 ft² gap. The remaining 0.586 ft² is a measurement residual between cleaned buffered regions and the triangulated ribbons. It is below the one-square-foot cleanup threshold. No missing program is assigned to it.</p>
<p>The original strip includes 491.3 ft² of half risers, 316.7 ft² of seat edges, 595.7 ft² of perimeter planters, two garden pockets (141.3 ft²) and two timber platforms (141.1 ft²). These are overlays. The access outline covers 10,394.9 ft² and overlaps the strip by 1,344.9 ft². Bank fields, strip and rain gardens together cover 31,196.1 ft² after excluding vehicles and building features. Court paving and stair overlays are reported separately. <a href="Surfaces.json">Mesh quantities</a></p>"""
import pypdfium2 as pdf
doc=pdf.PdfDocument(next(out.glob('*extension-plan.pdf')))
doc[0].render(scale=2).to_pil().save(out/'plan.webp',lossless=True)
html+="""<h2 id="rules">03 &nbsp; From the canyon to the banks</h2>
<p>At Namba Parks the garden edge is also a route. Photograph 8 shows terraces turning past one another, opening views across the void. The glazed bridge in 6 and lift in 7 make level changes visible. Views 19 and 21 show solid edges interrupted by glazed connections. The daylight and acoustics board suggests that the same deep section shelters the lower walk and limits sun. The structural board infers stacked supports. Neither its loads nor its environmental readings transfer to Miami.</p>
<p>The earlier Gathering study wrapped an interior bend with gallery walks, seats and an open stage. The Miami extension carries this movement across the court at grade. The arms of the walk widen around planting and seating. Unlike the precedent, they must also give way to the service drive. Use the gallery returns and upper walks to test visual contact before adding more enclosure.</p>
<h3>Rule A · source stations</h3>"""
def station(m):
    pts=m['stations'];rings=[g['hull'] for g in pts]
    if 'polygon' in m:rings.append(m['polygon'])
    q=np.vstack(rings);x,z=q.min(0);u,v=q.max(0);factor=min(325/(v-z),180/(u-x))
    def path(poly,c,fill='none'):
        p=' '.join('%.2f,%.2f'%(12+(v-j)*factor,12+(i-x)*factor) for i,j in poly)
        return f'<polygon points="{p}" stroke="{c}" fill="{fill}" stroke-width="1"/>'
    a='<svg viewBox="0 0 350 206" xmlns="http://www.w3.org/2000/svg">'
    if 'polygon' in m:
        a+=path(m['polygon'],'#B9BEC6')
        for layer in m['plan']:
            if layer['name'].endswith('amphitheater floor'):
                a+=''.join(path(p,'#1293C2','#073C52') for p in layer['contours'])
    for g in pts:
        c=dict(L='#D6AD4F',U='#9BD5E4',V='#43A9CF')[g['letter']]
        a+=path(g['hull'],c,c)
    return a+'</svg>'
html+='<div class="pair">'
for n,m in [('Reference',rules['references']['vertical-walls'])]+[(n,rules[n]) for n in names]:
    (out/(n+'.svg')).write_text(station(m))
    html+=f'<figure><a href="{n}.svg"><img src="{n}.svg" alt="{n} source hulls"></a><figcaption>{n} · '+str(len(m['stations']))+' stations</figcaption></figure>'
html+='''</div><p>Plan hulls at independent scales. Gold L, pale U and blue V. The original 8 ft study has two of each. Three lifts permit terrace tilts of ±12°, yaw of 0° or ±15°, and upright inner letters with 0.8 ft hull clearance. The site routine takes the first example of each glyph and translates its saved pose. Starting near the territory label, it rewards separation with a clustering penalty, checks a 2 ft radius gap and rejects full-size envelopes outside the territory or local height band. The requested counts are 14 and 8. The curve comes from the polygon, the station fields and their offsets.</p>
<h3>Rule B · the section changes</h3>
<p>The prototype uses level platforms, global-Z supports, inner-contour recesses and two successive bands. The site routine clips the station hulls expanded by 0.8 ft to each height region. Above a 0.75 ft base, the banks fill the territory beyond successive offsets at 3.5 ft intervals. The rise is the lesser of 1.5 ft and 12% of the 8 ft letter, giving 0.96 ft. Eight banks reach 8.43 ft above the datum. Measured runs are 3.501 ft south and about 3.52 ft north.</p>
<p>Articulation consolidates the banks at +3.223, +5.143, +6.103 and +9.943 ft. Intersecting the exterior amphitheater perimeter with the court side yields 41.35 ft Southern and 58.3 ft Northern attachment lines. The base strip shares 91.15 ft of boundary, with 31.0 and 20.4 ft flush. The new stairs overlap the terminal banks locally. These lengths describe the preserved strip before those caps.</p>
<div class="pair"><figure><img loading="lazy" src="../illustrations/01-saved-amphitheater-axon.png" alt="Saved terraces"><figcaption>Eight source banks</figcaption></figure><figure><img loading="lazy" src="../illustrations/02-developed-amphitheater-axon.png" alt="Consolidated terraces"><figcaption>Planted terraces and the crown walk</figcaption></figure></div>
<p><a href="Rules.json">Source populations, parameters, contours and study hashes</a> · <a href="../Landscape.json">Original Stage A geometry ledger</a></p>
<h2 id="views">04 &nbsp; What changed at eye level</h2>
<p>Earlier views on the left, coordinated model on the right. The rasterizer now uses reciprocal depth for perspective projection and world-space shadows. Hemisphere fill and reflected light preserve depth on recessed faces. Only tagged panes receive glass. The same rounded camera records and 66° fields of view are used without illustrative people.</p>'''
for k,desc in [('11-view-upper-terrace-north','Upper terrace · the distant gray skyline on the right is adjacent development. The nearer recessed wall belongs to the Northern gallery.'),('12-view-crossing-north','Crossing · the right wall is the Northern gallery. Room Within Volume and the plate appear across the court. Both gallery levels exist. Qualifying returns still need review.'),('13-view-court-to-terraces','Court · the doorway on the right is in the Southern Vertical Void Lobby field. The large gray forms to the left are context.')]:
    html+='<h3>'+desc.split(' · ')[0]+'</h3><div class="pair">'
    for prefix,ext,lab in [('../illustrations/','png','Before'),('','webp','Coordinated')]:
        html+=f'<figure><a href="{prefix}{k}.png"><img loading="lazy" src="{prefix}{k}.{ext}" alt="{lab}"></a><figcaption>{lab}</figcaption></figure>'
    html+=f'</div><p>{desc.split(" · ")[1]} <a href="{k}.png">PNG</a> · <a href="{k}.webp">WebP</a></p>'
html+='''<a href="09-section-longitudinal.png"><img src="09-section-longitudinal.webp" alt="Longitudinal section"></a><p><a href="Source-visibility.json">Original visible groups</a> · <a href="Visibility.json">Revised groups and approximate plan attribution</a></p>
<h2 id="files">05 &nbsp; Review downloads</h2><p>Extract each ZIP fully. Open the relative IDML, or run Open-local.jsx from InDesign's Scripts panel to bind the INDD to the extracted Links folder. Licensed Changeling Neo and Arial required.</p>'''
for f,name in [('packet','22 × 11 in study'),('posters','18 × 18 in study')]:
    html+='<h3>'+name+'</h3><nav>'+''.join(f'<a download href="{f}.{ext}">{label}</a>' for ext,label in [('zip','INDD + IDML + Links'),('pdf','PDF'),('png','300 PPI PNG'),('webp','150 PPI WebP')])+'</nav>'
html+='<h3>3D files</h3><p>GLB uses metres. OBJ uses world feet, Y up. Rhino uses feet, X / −Z / Y. OBJ packages contain MTL and primitive records.</p>'
for f in ['Miami-site.glb','Landscape.glb','Landscape.3dm','Miami-site-OBJ.zip','Campus-OBJ.zip','Landscape-OBJ.zip']:
    html+=f'<p><a download href="{f}">{f}</a> · {(out/f).stat().st_size/1e6:.2f} MB</p>'
html+='<p>Architectural review remains open. All Centralized grades await floor-by-floor confirmation.</p></html>'
(out/'index.html').write_text(html,encoding='utf8')
