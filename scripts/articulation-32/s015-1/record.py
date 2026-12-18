"""Review record, independent of the three public boards."""
from assembly import *
import pymupdf as fitz
from math import dist
D=OUT/'evidence'
rd=lambda p:json.loads(p.read_bytes())
b=rd(mo.B1/'Access.json')['Southern']
doc=fitz.open()
ink=(.08,.16,.17);green=(.015,.38,.36);gold=(.68,.37,.04);grey=(.28,.35,.36);line=(.8,.83,.81)
cyan=(.04,.93,.95);yellow=(1,.8,.19);red=(1,.27,.15);white=(1,1,1)
def text(x,y,t,s=11,col=ink,bold=False):
    page.insert_text((x,y),str(t),fontsize=s,color=col,fontname='hebo' if bold else 'helv')
def rule(x,y,w):page.draw_line((x,y),(x+w,y),width=.7,color=line)
def new(title,deck):
    global page
    page=doc.new_page(width=960,height=660)
    page.draw_rect(page.rect,fill=(.976,.974,.957),color=None)
    text(36,33,'THE INTERFACE     /     MIAMI INNOVATION EXCHANGE                                     S015.1     /     SOUTHERN CORNER',10,green,True)
    text(827,33,'DESIGN   7      /   %02d'%len(doc),10,green,True)
    text(36,75,title,27,ink,True)
    text(36,99,deck,12,grey)
    rule(36,117,888);rule(36,619,888)
    text(36,641,'REVISION 002     /     LOCAL REVIEW     /     ASSIGNMENT 4     /     DIMENSIONS IN FEET',9,grey,True)
    text(663,641,'All Centralized grades await floor-by-floor review.',10,green)
def para(x,y,w,h,t,size=11.6):
    text(x,y,h,11,green,True)
    lines=[]
    for word in t.split():
        if not lines or fitz.get_text_length(lines[-1]+' '+word,fontsize=size)>w:lines.append(word)
        else:lines[-1]+=' '+word
    for i,s in enumerate(lines):text(x,y+20+i*(size+4),s,size)
    end=y+20+i*(size+4)
    assert end<615,(h,end)
    return end
def table(x,y,widths,rows,h=26,size=11):
    for j,row in enumerate(rows):
        dx=x
        if not j:page.draw_rect((x,y,x+sum(widths),y+h),fill=ink,color=None)
        else:rule(x,y+h,sum(widths))
        for s,w in zip(row,widths):
            assert fitz.get_text_length(str(s),fontname='hebo' if not j else 'helv',fontsize=size)<w-7,(s,w)
            text(dx+6,y+h*.68,s,size,white if j==0 else ink,not j)
            dx+=w
        y+=h
    return y
def path(q,col=cyan,w=2,dash=False):
    page.draw_polyline([P(*v) for v in q],color=col,width=w,dashes='[4 3] 0' if dash else None,lineJoin=1)
def mark(q,t,dx=10,dy=-10,c=yellow):
    x,y=P(*q);x1,y1=x+dx,y+dy;ww=fitz.get_text_length(t,fontsize=10,fontname='hebo')+10
    page.draw_line((x,y),(x1,y1),color=ink,width=2)
    page.draw_line((x,y),(x1,y1),color=c,width=1)
    page.draw_circle((x,y),2.5,color=ink,fill=c,width=.5)
    page.draw_rect((x1-ww/2,y1-8,x1+ww/2,y1+8),fill=ink,color=None)
    text(x1-ww/2+5,y1+3.5,t,10,c,True)
def plan(key,x,z,w,d,k,top=135):
    global P
    from PIL import Image
    x0,z0,pitch=(1068,-2518,11) if key=='ground' else (1096,-2514,14)
    a=Image.open(TMP/(key+'.png')).crop(tuple(round(v*pitch) for v in (x-x0,z-z0,x+w-x0,z+d-z0)))
    f=TMP/('review%d.png'%len(doc));a.save(f)
    page.insert_image((36,top,36+k*w,top+k*d),filename=str(f))
    P=lambda u,v:(36+k*(u-x),top+k*(v-z))
from shapely.geometry import Polygon,LineString,box
from shapely.ops import unary_union
from PIL import Image
v=rd(D/'Study.json');a=rd(D/'Comparisons.json');t=rd(OUT.parent/'s015/evidence/occupied.json')
def labeltext(q,t,dx,dy,c=yellow):mark(q,t,dx,dy,c)
def field():
    h=unary_union([Polygon(z) for z in S['field']]);path(list(h.exterior.coords),yellow,1.2)
def stair(i):
    global P
    r=v['stairs'][i];b=t['stairs'][i]['tread'];c=lambda j:np.array([b[j]['x'],b[j]['z']])
    u=c(26)-c(0);u/=np.linalg.norm(u);w=np.array([-u[1],u[0]])
    # Registered stair axes in plan and elevation, identical orientation for the two flights.
    new('F%d   /   A turn, a ceiling edge and an arrival'%(i+1),'Stair study   /   Plan and unfolded section in feet. Red identifies the first conflict at each test. Gold dashes show additions under study.')
    page.draw_rect((36,136,505,585),fill=ink,color=None)
    P=lambda x,z:(111+((np.array([x,z])-c(0))@u)*12,232+((np.array([x,z])-c(0))@w)*12)
    text(52,156,'01    /    PLAN     ·     TREAD 0 TO 52',10,yellow,True)
    for j,step in enumerate(b):
        corners=[P(*(c(j)+u*x*step['depth']/2+w*y*step['width']/2))for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        page.draw_polyline(corners,color=white,closePath=True,width=.5)
    for j,k in [(53,1),(55,-1)]:
        x,y=P(*c(j));dy=b[j]['width']*6
        page.draw_rect((min(x+k*14.4,x+k*21.6),y-dy,max(x+k*14.4,x+k*21.6),y+dy),color=yellow,dashes='[2 2] 0')
    path([c(0),c(53)-w*2,c(53)+w*2,c(55)],cyan,1.4)
    mark(c(0),'0',-24,-41)
    mark(c(42)+1.45*w,'C   /   42',32,46,red)
    mark(c(55),'B   /   top',-16,65,red)
    mark(r['mid']['first']['pt'],'A   /   turn',-18,-41,red)
    text(53,367,'02    /    SECTION     ·     SAME THREE TESTS',10,yellow,True)
    e=lambda j:(66+j*7.54,549-(b[j]['y']-1.185)*4.9)
    for j in range(53):
        x,y=e(j);page.draw_line((x-3.77,y),(x+3.77,y),color=white,width=1.25)
        if j:page.draw_line((x-3.77,y),(x-3.77,e(j-1)[1]),color=white,width=.55)
    for j,q in [(26,'A'),(52,'B'),(42,'C')]:
        x,y=e(j);page.draw_circle((x,y),3,fill=red,color=None);text(x-4,y-12,q,10,yellow,True)
    text(53,571,'Elevation trace by tread index   /   29.47 ft rise    ·    27 + 26 treads',10,white)
    para(535,151,378,'A    /    INTERMEDIATE TURN    +16.197','The 2.40 by 7.80 ft landing loses support across a 3 ft sweep. '+('Hanger 242 intersects the first station. Moving the rail alone leaves the hanger. Omitting the hanger alone leaves the inner rails.' if not i else 'Rails 5824 and 5825 also cross the strip. A rail adjustment alone leaves the unsupported edge.')+' Adding 0.60 ft outward costs 4.68 square feet. Moving the cross-line 0.30 ft outward then supports 41 of 41 stations. '+('Hanger 242 still needs a new suspension point.' if not i else 'The revised cross-line clears the inner rails. Bearing is unverified.'),11)
    para(535,313,378,'B    /    UPPER ARRIVAL    +30.653','A 0.60 by 3.80 ft extension costs 2.28 square feet. The added prism intersects the retained shell and a wall return. '+('The revised approach first loses support at 0.60 ft. Keep the return and investigate a lateral entry within the deck.' if not i else 'The first approach station still lacks side support. Recessing a return or trimming the edge would affect the original envelope.'),11)
    para(535,443,378,'C    /    RETURN FLIGHT','At tread 42 the ceiling face sits only 0.052 ft above the step at +1.45 ft off axis. Testing 38 strips per tread shows this conflict inside a 3 ft walk. Screen a local ceiling notch separately from both landing changes. The outer strips also meet guards and carriage fittings. Retain them. The centre ray alone misses the obstruction.',11)
    text(535,593,'No repairs applied. Do not select a core from these tests.',10,gold,True)
stair(0);stair(1)
new('The two stair approaches','Registered X and Z in feet. The short line can be drawn to the actual arrival, but the full walking strip cannot complete it.')
plan('upper',1097,-2508,113,118,3.88)
path(v['upper'][1]['q'],cyan,2)
path(v['upper'][1]['toLink']['q'],yellow,1.5,True)
path(v['fromLink'][1]['q'],yellow,1.5,True)
path(v['cross']['link'],red,3,True)
mark([1174,-2495],'Inspection',-55,-20)
mark([1142,-2444],'F1 edge',-52,-21,red)
mark([1118,-2408],'F2 edge',39,17,red)
mark([1153.25,-2426.04],'Returns',52,21,red)
para(506,153,408,'CYAN    /    FROM THE INSPECTION BENCH','The 83 ft grid walk starts at (1173, -2494). Connect the occupied point (1174, -2495) by 1.41 ft. From (1142, -2444), add 2.14 ft to the centre of F1, then 0.58 ft to the recorded stair trace. The joined 3D line measures 87.14 ft. A 3 ft strip loses support at 83.61 ft near Z -2444.8. The centreline alone is misleading.')
para(506,303,408,'GOLD    /    AN EARLIER CHOICE','The eight tested origins reach only their own stair vicinity through existing openings. The nearest supported search cells still fall 41.96 ft short of F2 from S-06 and 16.95 ft short of F1 from S-07. The gold study aims at a pair of recesses before returning to the other stair. Red marks the blocked link.')
para(506,435,408,'RECORD VERSUS WALK','F1 runs 70.82 ft to sample 107. F2 runs 75.96 ft to sample 114. The recorded upper tails add 85.16 and 49.03 ft respectively. The older inspection route reached the F1 foot in 205.84 ft and shared about 211.54 ft before its nominal branch. The actual S1 and S2 approaches coincide for another 6.58 ft before diverging at (1137, -2436). Both depend on F1.')
new('Eight origins   /   two conditional descents','Assignment 4 section 1.1 studio tests only. The limits are 300 ft travel, about 100 ft to choice and 149 ft between exits.')
rows=[['Origin X, Z','Stair','Upper ft','To foot','Local door','Via pair','Split at ft','Split X, Z']]
for j,(h,o) in enumerate(zip(v['upper'],a['conditional'])):
    rows.append(['%d, %d'%tuple(h['origin']),'F1' if j<6 else 'F2',f"{h['span']:.2f}",f"{h['foot']:.2f}",f"{o['local']:.1f}",f"{o['viaPair']:.1f}",f"{o['split']['length']:.1f}",'%d, %d'%tuple(o['split']['at'])])
table(36,136,[143,80,99,99,113,103,100,151],rows)
para(36,405,416,'HOW TO READ THE TRIPS','Local means F1 to S1 or F2 to S2. Via pair assumes both recesses open and uses the other flight and door. Distances include the short landing connections, stair traces and lower approaches. All eight local walks lose side support at their stair heads. Every paired route crosses retained construction. No pair qualifies.')
para(503,405,414,'WHERE CHOICE ENDS','The hypothetical paths diverge at the listed points without a second shared upper grid node. For the inspector this moves the split to 26.41 ft. The two tracks are separate below, but S1 and S2 are only 38.13 ft apart. Their outside paths stop at different points on the same street reference. A through route to a public way is unverified.')
text(36,592,'Zero of eight independent routes verified. Distances describe tested lines, including failed segments. No life-safety certification.',11,gold,True)
new('Two recesses or a farther door?','Options measured separately. Study clearances describe space at risk. Neither intervention is present in the model.')
plan('upper',1136,-2435,29,22,14)
path(v['cross']['link'],yellow,2,True)
for i in [20,87]:
    q=v['cross']['sections'][i]['q'];mark(q,'Cut '+('1' if i==20 else '2'),64,19,red)
for x,z in [(1155,-2427),(1144,-2421)]:page.draw_circle(P(x,z),3,fill=cyan,color=ink)
para(36,476,410,'A    /    TEST THE RECESSES FIRST','The dashed 12.53 ft line leaves S-06 at (1155, -2427) for S-07 at (1144, -2421). A 3 ft strip uses 37.59 square feet. The first retained face is 1.99 ft in. The second lies near 8.75 ft. Preserve the glass and frames until structural and weather details can be studied.')
para(474,154,432,'WHY REMOVING THE RETURNS ALONE FAILS','The centre and both edge samples find deck at +30.65 ft. Of 121 parallel strips at 0.1 ft offsets, 99 have sampled support. None clears after excluding only the two side assemblies locally. Retained material remains. Two nominal 3 by 7 ft reveals put at least 42 square feet of face at risk, plus trim and retained construction. This is a collision test, not a cut order.')
para(474,319,432,'B    /    REMOTE THRESHOLD    (1256, -2478)','The proposed point is 151.10 ft from S1 and 118.89 ft straight from the F1 foot. Even the shortest recorded F1 trip gives 192.84 + 118.89 = 311.73 ft. Inspection gives 324.73 ft. Direct distance is a lower bound. From the lower landing approach at (1137, -2443) the search still meets the shell after 180.07 ft, 2.83 ft short at the last grid node.')
para(474,477,432,'COST AND SEQUENCE','A nominal 3 by 7 ft opening affects at least 21 square feet of facade. It would still need a landing, exterior connection and a second descent. The shortened inspection line gives a 276.85 ft straight lower bound, but adding the tested detour already exceeds 300 ft. Retain the corner and investigate existing S3 connections before a new door.')
new('A door is only part of the trip','S1 and S2 remain reachable below the stairs. Neither the street reference nor the two distant sills establishes independent public access.')
plan('ground',1070,-2467,109,80,4)
for i,h in enumerate(v['lower']):
    path(h['q'],[yellow,cyan][i],2)
    q=v['doors'][i];path([q['target'],q['outside']],[yellow,cyan][i],1.6,True)
    mark(q['target'],q['id'],-16,24,[yellow,cyan][i])
path(v['lower2']['q'],yellow,1.4,True)
mark([1137,-2436],'Split',42,17)
mark([1136.18,-2422.32],'12.63 clear',60,21,cyan)
mark([1141.462,-2446.115],'F1 foot',-39,-26)
mark([1117.18,-2409.58],'F2 foot',20,-35)
para(36,485,428,'APPROACH AND DISCHARGE','Step off tread 0 at +1.741 first. From 0.72 ft beyond its centre the lower 3 ft strips test clear. The full traces to S1 and S2 are 39.55 and 79.11 ft. The bent S2 segment below F2 has 12.63 ft minimum headroom. F2 to S2 is 25.30 ft including its first 0.70 ft. The two S2 lines rejoin at (1106.36, -2398.81).',11)
para(495,153,421,'DOOR SPACING    /    FEET','S1 to S3 measures 178.95, S2 to S3 only 144.41. S4 is 293.49 from S1 and 271.62 from S2. S3 to S4 measures 163.66. From the local floor search, a wall stops the S3 connector 2.00 ft past (1106, -2391). The S4 connector meets the shell 2.60 ft past (1175, -2418). The missing spans to their inside approaches are 114.21 and 231.56 ft.')
para(495,312,421,'THRESHOLDS AND GRADE','All four surveyed sills have sampled support across three tracks over 22 ft. S1 and S2 continue another 58.95 and 47.01 ft to X 1030. S3 meets court ground 1.99 ft beyond its apron. S4 loses edge support at 3.00 ft and shares 188.22 square feet with the vehicle study. At S4 a fixed floor guess drops to a deeper face at 10.50 ft. Downward rays from +2.17 follow the ramp, so this is not evidence of a hole.')
para(495,488,421,'STEP-FREE TRAVEL','Short lift approaches tested previously remain relevant. A continuous approach, moving lift, opening cycle, exterior grades and a confirmed public way remain unverified. Keep these separate from stair performance.')
new('Where the longer routes stop','Ground level    /    Left, a possible threshold at the corner. Right, the four existing doors in their registered positions.')
plan('ground',1097,-2503,177,89,3)
remote=v['remote'];g=remote['ground'];foot=v['south'][0][0]['toward']['q'][0]
path([foot,remote['exit']],white,1.2,True)
path(g['q'][:-1],yellow,1.9)
path(g['q'][-2:],red,2.1,True)
mark(foot,'F1 foot',-12,-39)
mark(g['q'][0],'Search start',-7,56)
mark(g['first']['v'],'Wall',-12,-35,red)
mark(v['doors'][0]['target'],'S1',5,-32)
para(36,433,254,'WHITE    /    STRAIGHT DISTANCE','The dashed 118.89 ft line begins at the foot of F1. It crosses fixed objects. The proposed door sits 151.10 ft from S1, enough for the studio spacing test alone. Neither a second flight nor a path to the street follows from this measurement.',10.9)
para(315,433,249,'GOLD    /    SEARCH ON THE FLOOR','The search starts at (1137, -2443), beyond the foot of F1. It reaches (1254, -2480) after 178 ft. The final diagonal crosses the wall at (1255.47, -2478.53). Even without that wall, 157.96 ft from inspection to F1 plus 180.83 ft here exceeds 300 ft before the joining walk.',10.9)
page.draw_rect((589,135,924,577),fill=ink,color=None)
P=lambda x,z:(630+x-1030,164+z+2500)
path([[1030,-2475],[1030,-2133]],white,.85,True)
for j,door in enumerate(v['doors']):
    path(door['street'],(.49,.61,.64),1.1,True)
    path([*door['path'],door['outside']],cyan,1.6)
    mark(door['target'],door['id'],*[(-12,-25),(-24,17),(24,3),(-33,-1)][j],cyan)
for j,h in enumerate(v['southLaunch'][0]):
    path([h['stop'],h['target']],red,1.2,True)
    mark(h['test'][0]['v'],['114 ft gap','232 ft gap'][j],48,11,red)
path(g['q'],yellow,1.25)
mark(remote['exit'],'Study only',-36,-22)
text(605,554,'X 1030    /    STREET REFERENCE',10,white,True)
text(605,568,'Gray paths still require a public-way check.',10,white)
text(589,596,'Red dashes show missing links to the two distant doors.',10.5,green,True)
new('A family reaches the gallery','A first visit from S1. A clear floor line does not protect a family from fabrication traffic or authorize use of the staff zone.')
plan('ground',1100,-2517,160,96,4.12)
for i,h in enumerate(v['visit'][:4]):path(h['q'],[yellow,cyan,cyan,cyan][i],1.65,True)
path([v['doors'][0]['target'],[1119.72106,-2435.93],[1120,-2436]],yellow,1.7)
path(v['visit'][4]['q'],white,.8,True)
path([[1241,-2471],[1244,-2464],[1244,-2460]],red,2)
for x in (1246,1249):page.draw_circle(P(x,-2466),3.9,color=ink,fill=red)
for q,m,dx,dy in [([1110,-2439],'S1',-17,-26),([1170,-2501],'Family',-38,-31),([1245,-2469],'Wait',-19,-38),([1240,-2465],'Counter',42,34),([1220,-2462],'Review',-30,30)]:mark(q,m,dx,dy)
para(715,153,202,'01    /    ARRIVAL','From the sill allow 10.29 ft to the first junction. The earlier west approach crossed 79.77 ft of S-04. This 162 ft route to waiting crosses 89.46 ft. The white return crosses 90.83 ft. None enters S-03. Protecting even the outward crossing at 3 ft would reserve about 268 square feet before turns.',11)
para(715,368,202,'02    /    WAITING','The pair at X 1246 and 1249, Z -2466 clears the furniture. Red shows the moving cart. Reserving its full sweep cuts off the adjacent waiting approach. The supported search stops 7.21 ft short. Separate deliveries in time and retain staff control.',11)
para(36,551,869,'03    /    REVIEW AND RETURN','Allow 9 ft to the counter viewing point and 29 ft to device review. The next 91 ft approach clips the sliding track at 87.4 ft. Diverting via (1173, -2501) clears the last turn to the outside of the family room. Direct entry still meets the track and screen. Keep the screen. Test its opening and the 141 ft return separately.',10.8)
new('A case at the counter, four people outside','The transfer mechanism and the evening arrangement remain studies. Keep the planted edge and the public amphitheater open.')
plan('ground',1225,-2490,55,44,7.65)
field()
for x,z in v['eveningStudy']['q']:page.draw_circle(P(x,z),6.8,fill=cyan,color=ink)
path([[1265.55,-2476.5],[1265.55,-2467.5]],cyan,1.5)
mark([1263,-2473.5],'Four positions',-61,-26,cyan)
mark([1251.97,-2469.15],'Wall',-42,-19,red)
mark([1239.7,-2463.08],'Tray',-33,36)
mark([1274,-2471],'Field',-16,56)
para(36,504,421,'THE TERRACE IS NOT AN ENTRANCE','From (1242, -2465) the direct walk to the steps first meets retained geometry at (1251.97, -2469.15), 10.8 ft out. No public opening is shown. The outdoor level is +3.223, about 2.01 ft above the indoor finish. Keep the 99-degree field cut and all six 5 by 5 ft cells.')
para(488,153,431,'THE CASE    /    GALLERY SIDE','The sealed front is interrupted at one end by a 3 ft steel tray between guides. The sash is raised. A 1.31 by 0.82 by 0.57 ft case clears the centre at local U 2.40, with its underside 3.36 ft above the fitting datum. At 4.00 ft the same box strikes the head. Staff would have to lift it over the observation rail. A 3 ft body stops at the tray.')
para(488,303,431,'THE SIDE PATH','At local V -2.30 the case also clears the side opening. The reader narrows the wider passage. No live sash, latch, arm reach or handling sequence was demonstrated. The gallery image shows inspection behind glass. At the family table the screen limits sight. Speech privacy remains untested.')
para(488,435,431,'EVENING    /    ADJOINING PAVING ONLY','One earlier point at (1266, -2478) fell inside a field cell. Move the four 1.85 ft body tests to X 1263, from Z -2476.5 to -2467.5 at 3 ft intervals. A 3 ft aisle runs for 9 ft at X 1265.55. The 114 surface samples meet the waterproof topping. Keep this proposal outside the field. No crowd limit, step-free connection, drainage or evening access is confirmed.')
new('The ceiling crosses the return','True transverse cuts through the middle of tread 42. Looking along each lower flight, positive offsets run to the right.')
V,F,K,M,_=mo.source.load_glb(OUT/'S015-Southern-Corner.glb')
for i in range(2):
    step=t['stairs'][i]['tread'][42];theta=v['stairs'][i]['ang']
    H=np.array([np.cos(theta),0,np.sin(theta)]);R=np.array([-H[2],0,H[0]])
    P0=V-[step['x'],step['y'],step['z']];seg=P0@H
    Q=np.column_stack([P0@R,P0[:,1]])
    sel=(seg[F].min(1)<0)&(seg[F].max(1)>0)
    left=36+i*455;cx=left+216
    page.draw_rect((left,134,left+432,413),color=None,fill=ink)
    text(left+15,155,'F%d    /    TREAD 42    +25.093 FT'%(i+1),10,yellow,True)
    xy=lambda x,y:(cx+56*x,360-56*y)
    for tri,k in zip(F[sel],K[sel]):
        if abs(Q[tri,0]).min()>6 and np.all(Q[tri,0]*Q[tri[0],0]>0):continue
        a0=[]
        for u,w in zip(tri,np.roll(tri,1)):
            if (seg[u]>0)!=(seg[w]>0):a0.append(Q[u]+(Q[w]-Q[u])*seg[u]/(seg[u]-seg[w]))
        if len(a0)!=2:continue
        h=LineString(a0).intersection(box(-3.7,-.53,3.7,3.36))
        if h.length>.001:page.draw_line(*[xy(*pt) for pt in h.coords],width=1.5,color=red if M[k]['material']=='partition' else white)
    for u in [-1.5,1.5]:page.draw_line(xy(u,0),xy(u,3.36),color=cyan,dashes='[3 3] 0')
    page.draw_line(xy(0,0),xy(0,3.36),color=grey,width=.5)
    text(cx-97,398,'-1.50',10,cyan);text(cx-4,398,'0',10,white);text(cx+70,398,'+1.50',10,cyan)
    page.draw_line(xy(1.45,.052),xy(2.55,1),color=yellow,width=.8);text(cx+144,301,'0.052 ft',10,yellow)
para(36,446,425,'RED    /    CEILING EDGE','The 3 ft test band is dashed in cyan. The two tests use the same 1.90 ft half-width. Elevations come from the triangle intersections, with 56 points per foot on both axes. The plotted slice is narrower in scope than the full tread-depth sweep. Neither inset shows a repair.')
para(500,446,416,'TEST A LOCAL RELIEF BEFORE A LARGER OPENING','The 0.963 ft long boxes catch the ceiling from 1.05 ft off centre in both directions. Removing only ceiling contacts within the middle 3 ft of tread 42 leaves no other fixed obstruction in that band apart from stair parts and floor finishes. Recheck soffit depth, guard attachments and the full run before any cut.')
new('What changed in S015.1','Same registered architecture. The room finishes, sample desk staging and drawing scale are specific to this review copy.')
for j,k in enumerate(['L','T']):
    x=36+j*454
    page.insert_image((x,135,x+434,319),filename=str(D/(k+'.png')))
    text(x,337,'L    /    Mullion separates the designer and the sample' if not j else 'T    /    Both hands and the adjoining work bay',11,green,True)
para(36,369,426,'MODEL AND MATERIALS','The pale band came from Southern.glb walk mesh 10. Three S001 fabrication probe surfaces at +1.18458 overlapped each other and the original slab. See articulation-interior-studies.cjs and articulation-source/build.cjs. The S015-suite aisle lies farther east. The review rebuilds two finish solids at +1.215 following the program boundary and existing slab. The restored area is 607.26 square feet of S-04 floor and 285.93 of S-05 ash. The floor repair is part of the review model.',11.1)
para(36,539,426,'JOINT CHECK','Within the 893.20 square foot footprint the two finish tops have zero measured overlap and no uncovered interior at 0.001 ft edge tolerance. Door sills remain separate.',10.7)
para(499,369,422,'CYCLES    /    PROJECT COORDINATES IN FEET','Camera T at (1241.70, 6.38, -2471.78) uses a 67 degree horizontal field. Camera L was tested in the same staged model. The cart worker stands clear at (1244.27, -2457.60), outside the main view. The figures are stylized. Daylight is supplemented by area and task lighting. No reference pixels were used.',11.1)
para(499,525,422,'REGISTRATION','All door coordinates and the last F1 tread agree within 0.001 ft. Only the old paper coordinates needed a Z correction. The GLB uses metres and Y up. The Blender scene maps X, -Z, Y and shares all 667 source meshes.',10.7)
new('Review limits and production checks','The boards and this record have separate downloads. No study option changes the approved architecture.')
table(36,135,[239,209,220,218],[['Drawing','Scale in / ft','20 ft on sheet','Effective ppi'],['Main plan','3/32','135 pt','320'],['Ground locator','1/40','36 pt','440'],['Upper gallery','1/32','45 pt','448'],['Both sections','1/8','180 pt','320'],['Sample desk / key','18 in view / 3.45 pt per ft','69 pt on key','300 / 417']])
para(36,322,420,'GRAPHICS','The main plan comes from a fresh 4720 by 2640 projection. The old main plan used 1/16 inch per foot. Now the same length reads 1.5 times larger. Closed cut loops receive white fill in section. The roof line follows the model wall cap. Open loops remain strokes. The plan cuts 4 ft above each datum. The fold turns back 4 ft across the landing. B is at Z -2493.55.',11)
para(36,467,420,'DELIVERY','Three individual pages match the packet at 150 ppi. Each is 1584 by 792 pt with a 30 pt title, 9 pt outlined credits, 6600 by 3300 print PNG and 3300 by 1650 WebP. All six extracted layouts opened with original Links unavailable. No relink, overset or missing font was reported. Keep the package together. The optional helper is for recovery.',11)
para(497,322,425,'TEST LIMITS','The 1 ft floor search samples support at the centre and corners. Selected walks use a 3 ft strip at intervals up to 0.2 ft. Stair sweeps use 0.1 ft transverse bins. No test simulates people passing, moving hardware, fire conditions, live loads or actual delivery operations. The old measurement set and original descriptor formulas remain intact. No new scores were assigned.',11)
para(497,467,425,'DECISIONS STILL OPEN','Retain 5012c4a1, 9071c4ff and all six 60/40/20 ft regions. Preserve the roof, letter faces, recessed returns, gardens and both gallery levels. Hold the core, displacement, facade, stair and exit changes, accessibility, evening use, landscape, vehicle coordination, N4 clearance, true north, presentation and all grades for owner review. N008 has not begun.',11)
doc.save(OUT/'S015-Record.pdf',garbage=4,deflate=True)
