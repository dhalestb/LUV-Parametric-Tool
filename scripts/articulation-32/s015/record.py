"""Review record, independent of the three public boards."""
from assembly import *
import pymupdf as fitz
from math import dist
D=OUT/'evidence'
rd=lambda p:json.loads(p.read_bytes())
r=rd(D/'Checks.json');g=rd(D/'occupied.json');b=rd(mo.B1/'Access.json')['Southern']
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
    text(36,33,'THE INTERFACE     /     MIAMI INNOVATION EXCHANGE                                     S015     /     SOUTHERN CORNER',10,green,True)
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
    x0,z0,pitch=(1080,-2518,19) if key=='ground' else (1096,-2514,15)
    a=Image.open(TMP/(key+'.png')).crop(tuple(round(v*pitch) for v in (x-x0,z-z0,x+w-x0,z+d-z0)))
    f=TMP/('review%d.png'%len(doc));a.save(f)
    page.insert_image((36,top,36+k*w,top+k*d),filename=str(f))
    P=lambda u,v:(36+k*(u-x),top+k*(v-z))
def crossings():
    """Unfold the actual two-segment S2 line. Intersect triangles in world feet."""
    new('Below F2 and at the stair turns','Section along the S2 approach and an isolated repair study. No changes to slab, wall, stair, hanger or rail are included in the model.')
    points=np.array([[1137,-2432],[1137,-2426],[1133,-2408]],float)
    P,T,K,M,_=mo.source.load_glb(OUT/'S015-Southern-Corner.glb')
    x0,y0,k=49,516,17.6
    def at(s,h):return (x0+s*k,y0-h*k)
    page.draw_rect((36,135,488,547),color=None,fill=ink)
    for h in [1.215,8.215,16.197]:
        page.draw_line(at(0,h),at(24,h),color=grey,width=.4,dashes='[3 4] 0')
    off=0
    for a,b in zip(points,points[1:]):
        L=np.linalg.norm(b-a);u=(b-a)/L;local=P[:,::2]-a
        d=local@np.array([-u[1],u[0]]);s=local@u
        mask=(d[T].min(1)<0)&(d[T].max(1)>=0)
        w=T[mask];wh=K[mask];e=d[w]>=0;one=e.sum(1)==1
        idx=np.argmax(np.where(one[:,None],e,~e),axis=1)
        i,j,t=[w[np.arange(len(idx)),(idx+n)%3] for n in range(3)]
        q=np.c_[s,P[:,1]]
        def interp(v):return q[i]+(q[v]-q[i])*(d[i]/(d[i]-d[v]))[:,None]
        import shapely
        for start,end,gid in zip(interp(j),interp(t),wh):
            line=shapely.LineString([start,end]).intersection(shapely.box(0,-1,L,20))
            if line.length<.001:continue
            color=cyan if M[gid]['material']=='glass' else white
            page.draw_polyline([at(off+x,y) for x,y in line.coords],color=color,width=.8)
        off+=L
    text(51,157,'S2 APPROACH    /    MATCHED HORIZONTAL AND VERTICAL SCALE',10,yellow,True)
    for x,h in [(4.47111+5.62123,12.62994),(10.40,15.41)]:
        page.draw_line(at(x,1.215),at(x,1.215+h),color=cyan,width=1)
        for y in (1.215,1.215+h):page.draw_line(at(x-.15,y),at(x+.15,y),color=cyan,width=1.2)
    for x,t,dx in [(10.09,'12.63 ft',-79),(10.40,'15.41 ft',24)]:
        u,v=at(x,10);page.draw_line((u,v),(u+dx,v),color=cyan,width=.7)
        text(u+dx-18,v-5,t,10,cyan,True)
    page.draw_line(at(0,8.215),at(24,8.215),color=yellow,width=1,dashes='[4 3] 0')
    text(335,363,'7 ft probe height',10,yellow)
    page.draw_line(at(0,-.65),at(10,-.65),color=white,width=1.4)
    text(52,542,'0',9,white);text(208,542,'10 ft',9,white)
    text(331,538,'Toward exit S2   >',10,white,True)
    para(36,574,453,'BENT CUT','Start (1137, -2432), bend at (1137, -2426) and end (1133, -2408).',10.5)
    para(515,152,400,'VERIFY BEFORE CHANGING F2','White strokes intersect the review mesh. The gold line tests the occupied strip above +1.215 ft. The two minimum headroom readings lie close together on opposite sides of the stair gap. Leave the space below F2 clear of storage. There is no reason here to cut this flight for S2.')
    para(515,296,400,'LOCAL OPTION 1    /    TURN','Keep the rise, both runs and outer letter surfaces. Test adding 0.60 ft at the outside of the 2.40 ft turn platform to reach a 3 ft study depth. Keep the 7.80 ft span. Set the inside rail back from the cross-line and reroute hanger 242 clear of the head zone. The allowance adds 4.68 ft² per turn before rail deductions. Retest the tread 42 soffit.')
    para(515,469,400,'LOCAL OPTION 2    /    ARRIVAL','Test a 0.60 by 3.80 ft infill at each upper threshold. Keep the run open below. Reject the patch if the edge lacks support or takes headroom from the flight. These repairs do not solve exit separation. Test the two reveals and remote discharge independently.',11.3)

def study():
    new('The last tread and the street','F1 reaches a supported lower landing. The remaining test is whether the full descent and discharge work together.')
    plan('ground',1075,-2467,95,76,5.15)
    for key,c in [('S2',cyan),('S1',yellow)]:
        a=g['ground'][key];path(a['q'],ink,4);path(a['q'],c)
        path([a['q'][-1],a['path'][0]],c,1.6,True)
        mark(a['q'][-1],key,-9,-25,c)
    mark([1141.463,-2446.115],'F1   last tread',-12,-46)
    mark([1137,-2442.576],'split',42,25)
    mark([1136,-2422],'below F2',54,-13,cyan)
    text(36,560,'Yellow   S1      /      Blue   S2      /      Dashes   outside doors',11,green,True)
    para(36,585,480,'REGISTRATION','Overlay Z must be reflected about -2470. All four doors agree within 0.001 ft.',11)
    para(541,149,378,'01   LOWER LANDING','The supplied F1 point falls on tread 0 at X 1141.463, Z -2446.115. The tread top is +1.741 and finished floor +1.215. A floor-only probe here hits the tread underside. Taking the step first leaves 5.21 ft from the nosing to the plotted split.')
    para(541,292,378,'02   APPROACH AND SILL','From 0.72 ft beyond the tread centre, a 4 ft strip has support for 4.96 ft with 23.77 ft overhead. A 3 ft band continues to S1, with 7.62 ft minimum centre headroom. The 2.75 and 3.75 ft plan offsets to S1 and S2 cross built thresholds. A 3.5 ft sweep hits both jambs.')
    para(541,436,378,'03   OUTSIDE THE DOOR','S1 is 39.55 ft from the tread centre. Its 22 ft forecourt falls from +1.225 to +0.698. The next 58.95 ft to the B1 street proxy X 1030 also tests clear. S2 is 79.11 ft plus 22 and 47.01 ft. The 3.15 ft pocket tracks have no hinged arc. Return shifts, moving leaves, slide hardware and legal public-way continuity still need review.')
    new('Two flights, one unresolved turn','The survey traces include long upper-floor walks. The ascent ends at the physical arrival landing on each stair.')
    table(36,137,[113,95,92,132,126,114,106,110],[
        ['Stair','Treads','Rise each','Tread / width','Turn elevation','To arrival*','Upper walk','B1 total'],
        ['F1   S-06','27 + 26','0.556','0.965 / 3.80','+16.197','70.82','85.16','155.98'],
        ['F2   S-07','27 + 26','0.556','0.965 / 3.80','+16.197','75.96','49.03','124.98']])
    text(36,237,'* 3D recorded paths split at samples 107 and 114. Short direction changes are retained. A separate turning tread shares the landing level.',10,grey)
    para(36,273,419,'OPENINGS AND CLEARANCE','Ground +1.185 to upper +30.653 gives a 29.468 ft rise. The 2.40 by 7.80 ft mid-landings connect parallel flights 4 ft apart. On both returns the lowest upward ray 0.08 ft above the treads at centre and ±1.30 ft reads 7.54 ft. At +1.45 ft off axis, tread 42 grazes an S-04 ceiling edge only 0.052 ft above the tread. Trace the ceiling cut and guards before widening the clear band.')
    para(36,454,419,'STAIR HEADS','Both upper landings are 2.40 by 3.80 ft. Centre headroom is 11.25 ft. A direct 3 ft approach loses side support after 0.19 ft at F1 and 0.59 ft at F2. B1 tails also touch a return or slab edge. A short point path alone cannot establish usable width.')
    para(498,273,420,'TURN AND REPAIR STUDY','A 2 ft probe turns on both saved traces. At 2.5 and 3 ft the F1 turn meets S-04 hanger 242 and F2 loses edge support. No tested 3 ft cross-line at local stations 25.0 to 26.8 clears the turn. First study moving that hanger, returning the inner rail, revising the lining and extending each landing within the existing opening. Check structure and handrails in a separate alternative.')
    para(498,454,420,'S2 UNDER F2','The two plotted overlap lengths are 5.62 and 5.99 ft. Their minimum centre headrooms are 12.63 and 15.41 ft. The 3 ft band clears. Turning too early off F2 instead hits carriage 0. Continue on the stair axis to 3 ft beyond tread centre, then turn toward X 1106.36, Z -2398.81 for S2.')
    crossings()
    new('Can a second stair be reached?','The inspection gallery and F2 occupy different walkable areas. The slab continues across the drawn break.')
    plan('upper',1096,-2514,114,125,3.54)
    a=r['upper'][1]['grid']['path']
    path(a,ink,3.6);path(a,cyan,1.6)
    path([[1155,-2427],[1144,-2421]],red,3)
    path([[1155.016,-2422.619],[1150.55,-2418.669]],yellow,2)
    for v,t,dx,dy in [([1174,-2495],'Inspection',-66,-31),([1142,-2444],'F1 approach',-52,-38),([1118,-2408],'F2',33,31),([1149.5,-2424],'test link',74,16)]:mark(v,t,dx,dy)
    text(36,598,'Cyan   Shorter approach only      /      Red   Unbuilt crossing test',10.5,green,True)
    para(465,151,447,'WHAT THE FLOOR SUPPORTS','All 31 centre probes along the 5.963 ft yellow line find slab at +30.653. Both ends hit enclosure. A 1 ft grid with 3 by 7 ft body and four foot probes places all six S-06 origins in one component, separate from both S-07 tests. The cyan walk ends about 2.14 ft from the F1 landing centre. It does not bridge the edge failure.')
    para(465,301,447,'FIRST ALTERNATIVE   /   EXISTING DECK','Test a 4 ft clear strip from (1155, -2427) to (1144, -2421) across 12.53 ft of existing deck. A 3 ft probe meets a return at 1.99 ft, then a transom, wall 3, recessed glass and the opposite face 8. Study paired operable panels within existing reveals. Reject a shift through tall letter faces. Check drainage, weather, guards and both stair heads before any opening.')
    para(465,465,447,'SEPARATION STILL GOVERNS','Even if the link works, F2 reaches S2 only 38.13 ft from S1. Study a remote threshold near X 1256, Z -2478, about 151 ft from S1. The test line meets wall 4 and a terrace rise. A new faced opening and exterior landing would require approval and a continuous route to the street. No such cut is in the GLB.')
    new('Travel and the limits of the drawing','Assignment 4, section 1.1   /   sprinklered study   /   149 ft separation   /   300 ft travel   /   choice at about 100 ft')
    rows=[['Upper origin X, Z','Approach','To stair foot','To S1','To S2','Independent descent']]
    for i,v in enumerate(r['upper']):
        doors=v['toDoors'];rows.append([str(v['origin']),('F1' if i<6 else 'F2'),'%.1f'%v['toFoot'],'%.1f'%doors[0] if i<6 else 'untested','%.1f'%doors[-1],'Unresolved'])
    table(36,133,[186,110,125,111,111,245],rows,h=21)
    text(36,344,'Lengths follow the recorded upper walk and the corrected lower approach. They include failed portions and end at the door. Exterior travel is separate.',10,grey)
    para(36,376,420,'DAYTIME   /   PATH CHOICE','All 13 S-04 and 14 S-05 bay approaches still have two sampled 3 ft paths before adding the queue. Longest trips are 113.06 and 184.61 ft. Longest shared lengths are 35.41 and 79.66 ft. S1 and S2 fail remoteness. The inspection trace shares 205.84 ft to the foot plus 5.70 ft before branching. Two F1 trials exceed 300 ft to S2. There is no verified upper choice.')
    para(495,376,422,'DISCHARGE   /   S3 AND S4','S1 to S3 is 178.95 ft. S2 to S3 is only 144.41 ft. Both S1 and S2 are over 271 ft from S4. No supported gallery link was established to either remote door. After the 22 ft forecourts, B1 first flags grade at 1.74 and 2.77 ft. New probes flag court or edge near 1.99 and 3.00 ft. The S3 shortcut also meets court paving and seating. S4 overlaps about 188 ft² of the drive outline using a buffered 3 ft strip.')
    text(36,593,'S3 and S4 have 4.08 ft openings. Confirm moving leaves, grades, planting and service-bay separation. The 26 ft vehicle drive remains a study.',10.4,green,True)

    new('The handoff and the public edge','The confirmed activity is a dry device review. The public steps, controlled research and production floor keep distinct uses.')
    plan('ground',1202,-2494,83,54,5.85)
    path([[1241,-2471],[1244,-2464],[1244,-2460]],cyan,2)
    for q in [[1238,-2472],[1241,-2472]]:page.draw_circle(P(*q),5,color=red,fill=red)
    for q in [[1246,-2466],[1249,-2466]]:page.draw_circle(P(*q),5,color=cyan,fill=cyan)
    for q in r['physical']['event']['places']:page.draw_circle(P(*q),5,color=yellow,fill=yellow)
    mark([1216.55,-2455.46],'Review',30,-56)
    mark([1235.62,-2459.66],'Handoff',-6,56)
    mark([1266,-2478],'Paved edge',30,-51)
    text(36,473,'Red   Queue conflict     /     Cyan   Revised wait and cart test     /     Gold   Evening option',10,green,True)
    para(36,508,483,'PUBLIC DEMONSTRATION   /   PROPOSAL ONLY','Only two of the six field centres land on clear structural topping. Planting, a stem and a retaining edge interrupt the original trace. Use the adjoining paved shoulder for one presenter and three guests, 3 ft apart along X 1266. The 8 ft strip beside them at X 1263.7 clears a 3 ft probe. No queue, evening booking or accessible arrival is assumed.',10.9)
    para(548,149,372,'LOCAL DAY    /    10 PEOPLE','Six staff and four visitors. Two at device review, two at handoff, two at the screened consultation, one courier, one inspector and two waiting. The model shows eight, with the queue tested separately. S-03 remains controlled. S-04 staff outside this sample are additional. Client C expects 400 to 500 across campus by day and about 800 in the evening.')
    para(548,314,372,'MOVE THE WAITING PAIR','The first two places interrupt both routes from (1241, -2471). At (1246, -2466) and (1249, -2466) their 1.85 ft body tests clear and centre points are at least 7.07 ft from tested S-05 paths. Keep the 3 ft cross aisle at Z -2469 open. Stop the 2 ft cart strip at (1244, -2460) before the reader and rail. Pass the closed case by hand.')
    para(548,485,372,'SEPARATE THE FLOWS','A staff grid route between the main lift and cart avoids S-04. A 94 ft review-to-consultation test also stays clear of fabrication. The tested visitor path to the west crosses about 80 ft of S-04. Reserve a protected visitor aisle for review. The direct line to the steps hits the exterior wall.',10.8)
    new('A smaller reservation next to the lift','Stacked test C retains the two existing shafts. It does not deliver the studio core target or resolve the second exit.')
    rows=[['Floor','Basis','Gross area','Added core','Core share','Net loss','Loss in window']]
    for i,v in enumerate(r['floors']):
        for k in 'ABC':
            a=v[k];rows.append([['Ground','Upper'][i],k,'%.1f'%v['gross'],'%.1f'%a['area'],'%.2f%%'%a['share'],'%.1f'%a['net'],'%.1f'%a['crop']])
    table(36,136,[113,90,130,126,130,120,179],rows,h=23)
    text(36,318,'Areas in ft². Each floor starts with 528.95 ft² of core including 109.50 ft² of lift area. Ground services 194.04 and reserve 129.36 are separate.',10.5,grey)
    plan('upper',1135,-2505,53,40,6.25,350)
    path(r['C']['ring'],yellow,2.6)
    mark([1152,-2475],'C',-48,-32)
    mark([1161,-2483],'Existing lift',52,-50)
    para(388,359,523,'C   /   HOLD FOR REVIEW','The 8 by 10 ft allowance is centred at (1152, -2475), rotated -39 degrees. It reserves service and support space beside the shaft. It touches 1.77 ft² of tested path bands and displaces the upper bay at (1153.34, -2475.12). A and B reach 20 to 30 percent numerically, with 1,568.90 and 1,948.06 ft² lost in the window. C loses 157.41 ft². None consumes the outdoor field. Confirm equipment, vertical continuity and relocation before selection.')
    para(388,499,521,'LIFTS   /   STEP-FREE REVIEW','Short 3 ft strips from both lift landings test clear on both levels. The main lift is within the inspection component. The second lift serves the F2 side. No continuous step-free itinerary has been demonstrated through the doors, car and exterior grade. Verify operating clearance, controls, turning, transfer and discharge independently. No lift is counted as a second stair.',11.1)
    new('What the measurements support','The site crop uses the same evaluator as Production 3.1. Columns separate the two formula sets. No Centralized grade was assigned.')
    q=[['S015    /    158 by 92 ft','Published before','Published now','Refined before','Refined now']]
    for k,name in [('openVolume','Open Volume'),('visuallyConnected','Visually Connected'),('circulationActivated','Circulation Activated'),('verticallyIntegrated','Vertically Integrated')]:
        q.append([name]+['%.4f'%r[label][key][k] for key in ('published','refined') for label in ('before','after')])
    table(36,137,[239,170,159,167,153],q,h=24)
    para(36,289,421,'OPEN VOLUME AND ACTIVATION','The saved open field measured 7,036 ft². The furnished baseline and revision measure 3,540 and 3,538 ft². The published score stays at its ceiling. Connected floor falls from 6,789 ft² developed to 5,244 furnished and 5,232 now. The evaluator retains 11 approaches. That count cannot establish exit independence.')
    para(494,289,429,'SIGHT AND VERTICAL CONNECTION','At the same 4,322 ground pairs, 3,474 visible lines become 3,473. The upper 3,935 of 4,368 are unchanged before people. The earlier ground sequence was 82.925% then 80.379%. The 6,498 to 6,495 ft² tall sample includes high-bay conditions. Only 2 of 8,930 cross-floor pairs see through. F1 occupies a real opening, with the turn still unresolved.')
    text(36,465,'ARCHIVED PROTO-FORMS    /    RECORDED SCORES IN THEIR OWN COORDINATE SYSTEM',11,green,True)
    rows=[['Source','Open Volume','Visually Connected','Circulation Activated','Vertically Integrated']]
    for k,title in [('gathering-stepped','Stepped Amphitheater'),('lobby-vertical-void','Vertical Void Lobby'),('gathering-linear','Linear Edge Gallery')]:
        rows.append([title]+['%.3f'%v for v in r['proto'][k].values()])
    table(36,479,[197,142,176,186,187],rows,h=23)
    text(36,597,'Use these as provenance only. The site run adds furniture and cart to the fixed 3.1 crop. People are a separate occupied visibility and route test.',10.4,grey)
    new('Light, privacy and operations','Evidence from the registered model is separated from the architectural interpretation. True north remains open.')
    para(36,149,418,'DAYLIGHT AND GLARE','At each of four indoor task points, zero of 96 upward rays reached 180 ft without an opaque hit. At the planted field centre 39 did. This sample uses 15-degree azimuth steps at four elevations and allows clear glass. It is a geometry screen, with no photometric sky or seasonal sun model. Use the task lights and check reflected glare with actual display finishes before adjusting glazing.')
    para(494,149,422,'NOISE AND PRIVACY','At the test eye (1237, -2472), the review and handoff targets are visible. The family target is hidden there, at arrival and at the stair foot. The screen stays. Close cases and use anonymous process cards in public view. The lining and fabric absorbers are proposed. The open route to S-04 still carries noise. Use scheduled quiet review periods and test speech isolation before specifying a door or partition.')
    para(36,333,418,'RAIN AND DRAINAGE','The paved evening strip reads +3.223 ft at the sampled points. The nearby growing medium reads +3.033 ft. This level difference does not prove positive falls, waterproofing or drain capacity. Keep carts inside and cancel the outdoor demonstration in driving rain. Test drainage and wind at any new recessed crossing. Avoid new runoff across the public steps.')
    para(494,333,422,'WAYFINDING AND SUPPORT','From arrival and the stair foot, the lower stair is visible but the two review targets are hidden. Study a two-sided directory at the split and a second cue at the gallery turn. Keep public waiting clear of the lift. Treat the ceiling hanger, slab edges, rails and any operable return as a coordinated structural and enclosure study. No bearing wall, roof or letter face has been cut.')
    text(36,526,'DECISIONS FOR DANIEL',11,green,True)
    text(36,551,'1    Prioritize the turn and landing repairs. Decide whether to study the paired reveals and a remote threshold separately.',11.5)
    text(36,572,'2    Confirm the proposed queue, protected visitor aisle and four-person evening test before changing operations or landscape.',11.5)
    text(36,593,'3    Defer core selection and program displacement. Preserve N4, accessibility, vehicle access, facade and presentation decisions as pending.',11.5)

    new('Review files and verification','The original 150 ft² stepped field, its six cells and the 99-degree cut are separate from the 158 by 92 ft study window.')
    para(36,148,422,'MODEL AND DRAWINGS','The S015 derivative includes the surrounding stairs and doors in a 230 by 140 ft context. Project X and Z stay in plan, Y is up and 1 ft equals 0.3048 m in the GLB. The plan cuts 4 ft above each datum. The section follows F1 out and back, then cuts consultation and inspection at Z -2493.55. Stair silhouettes are drawing entourage. The perspective uses stylized figures and simulated light.')
    para(494,148,428,'PRODUCTION TESTS','Three 22 by 11 in PDF pages match the separate sheets pixel for pixel at 150 ppi. Print PNGs are 6600 by 3300 and WebPs are 3300 by 1650. Measured 20 ft bars are 90 and 67.5 pt on plan, 180 pt in section and 69 pt on the camera key. Changeling Neo titles use 30 pt and credits use 9 pt outline. Vector cuts and labels accompany raster projections.')
    para(36,328,422,'EDITABLE PACKAGE','InDesign 22.0.1.10 opened three IDMLs and three INDDs after extraction. All fonts installed, zero overset frames, 18 graphics per set and effective image resolution 300 to 417 ppi. IDML links resolved directly. Native files retained the working path and were rebound to the extracted Links folder for testing. Use Open-local.jsx after extraction. Fonts are not distributed.')
    para(494,328,428,'REPRODUCTION','The reopened Cycles scene has 646 meshes and 497,165 source triangles, matching the GLB. The 5400 by 2290 render uses camera L. TypeScript passed. Local Chrome opened S015 directly, tested all three model views and returned from N072 through browser history. The four Preview groups remain. See Checks.json for sources and measurements, and Downloads.json for the separate HTTP digest check.')
    text(36,513,'SOURCE RECORD     /     DESIGN 7     /     CLIENT C',11,green,True)
    text(36,535,'Assignment 3 p. 3 and Assignment 4 sections 1.1, 2.2 and 2.4. Interface 3.1 sheets 04 and 14 to 17. B1 sheets 10, 11, 16, 17 and 19.',10.7)
    text(36,554,'S015 preliminary overlay, DXF and route file. The two supplied PDF checksums match. Tests use a 3 ft band, 7 ft body and 0.2 ft or closer samples.',10.7)
    text(36,573,'Northern 5012c4a1 and Southern 9071c4ff retain their 60 / 40 / 20 ft regions. Architecture 494e541d. Brief c916689f. Reading copy 3bd9efd4.',10.7)
    text(36,592,'This is a local design review. Occupancy, egress, public-way status, fire access and accessibility remain unverified. No approval is inferred.',10.7,green,True)
    doc.set_metadata(dict(title='S015 Southern Corner | Development and verification',author='The Interface | Design 7'))
    doc.save(OUT/'S015-Record.pdf',garbage=4,deflate=True)
if __name__=='__main__':study()
