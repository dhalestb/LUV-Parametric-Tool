"""S015.1 measurements and independent review options. All measured details in feet."""
from geometry import *
import pymupdf as f,pickle
from shapely.affinity import translate
data=rd(out/'Coordination.json');pdf=f.open()
ink='#132A38';sub='#405866';teal='#08688A';mint='#07816E';pale='#C8E3DE';light='#DDEAF0';sand='#F7E3C6';gold='#A56417';hot='#BF482D';slate='#9AAFB9';line='#B7C7D0'
rgb=lambda s:tuple(int(s[k:k+2],16)/255 for k in (1,3,5))
def txt(x,y,z,size=11,c=ink,bold=False):
    font='hebo' if bold else 'helv'
    assert x+f.get_text_length(z,fontname=font,fontsize=size)<=982,(x,y,z)
    pg.insert_text((x,y),z,fontname=font,fontsize=size,color=rgb(c))
def wire(pts,c=ink,w=.7,dash=None):
    pg.draw_polyline([tuple(q) for q in pts],color=rgb(c),width=w,dashes=dash)
def dot(p,r,c):
    pg.draw_circle(tuple(p),r,fill=rgb(c),color=None)
def arrow(q,r,c):
    q=np.array(q);r=np.array(r);v=r-q;v=v/np.linalg.norm(v);h=np.array([-v[1],v[0]])
    wire([q,r],c,1.55)
    pg.draw_polyline([tuple(r-6*v+3*h),tuple(r),tuple(r-6*v-3*h)],closePath=True,color=None,fill=rgb(c))
def paint(g,T,col=None,stroke=None,w=.55,dash=None,alpha=1):
    if g.is_empty:return
    if hasattr(g,'geoms'):
        for part in g.geoms:paint(part,T,col,stroke,w,dash,alpha)
    elif g.geom_type=='Polygon':
        sh=pg.new_shape()
        for ring in [g.exterior,*g.interiors]:sh.draw_polyline([tuple(T(pt))for pt in ring.coords])
        sh.finish(color=rgb(stroke)if stroke else None,fill=rgb(col)if col else None,width=w,closePath=True,even_odd=True,dashes=dash,fill_opacity=alpha)
        sh.commit()
    elif g.geom_type=='LineString' and stroke:wire([T(p) for p in g.coords],stroke,w,dash)
def para(x,y,w,z,size=11,c=sub):
    h=''
    for word in z.split()+['']:
        if not word or f.get_text_length(h+' '+word,fontsize=size)>w:
            txt(x,y,h,size,c);y+=size*1.36;h=''
        h=(h+' '+word).strip()
    return y
def note(x,y,w,label,body):
    txt(x,y,label,12,teal,True);end=para(x,y+20,w,body)
    assert end<=599,(label,end)
def page(label,title,summary):
    global pg
    pg=pdf.new_page(width=1000,height=624)
    txt(32,29,'THE INTERFACE     /     SOUTHERN CORNER      +      S015.1      /      '+label,10,teal,True)
    txt(829,29,'DESIGN 7    /    REVISION 002',10,teal,True)
    txt(32,65,title,24,ink,True)
    txt(32,88,summary,11.6,sub)
    for y in (102,588):wire([(32,y),(968,y)],line)
    txt(32,606,'TECHNICAL RECORD     /     For review only. No model changes. All Centralized grades remain pending.',9.5,sub)
    txt(875,606,'S015.1     /     %02d'%len(pdf),10,teal,True)
def key(x,y,color,label):
    wire([(x,y-3),(x+18,y-3)],color,3)
    txt(x+24,y,label,10,sub)
def before():
    page('01     /     DRAWING REVIEW','The bench overlap is real in plan. The stair clears the equipment.','The original drawing made the stair read as a continuous ground-level object. The revised cut separates the occupied floor from what passes above it.')
    for i,path in enumerate([s/'sheets/S015-01-Plan.pdf',out/'sheets/S015-01-Ground-Plan.pdf']):
        x=32+480*i
        txt(x,127,['BEFORE    /    Full stair outline and folded cut','AFTER    /    Seven treads below the cut, then a break'][i],12,teal,True)
        d=f.open(path)
        for y,clip,rect in [(140,(36,415,412,687),(x,140,x+329,378)),(140,(1130,145,1330,345),(x+335,140,x+456,261)),(266,(1129,484,1321,676),(x+335,267,x+456,388))]:
            pm=d[0].get_pixmap(matrix=f.Matrix(4.25,4.25),clip=f.Rect(clip))
            pg.insert_image(f.Rect(rect),stream=pm.tobytes('png'))
    txt(32,405,'Left in each pair     /     F1 main plan detail                         Right     /     Entrances at ground level above and at the upper gallery below',10,sub)
    wire([(32,423),(968,423)],line)
    note(32,449,280,'How to read the stairs','At +5.185 ft the cut falls between tread tops at +5.08 and +5.63. Solid lines end at the break. Dashes trace the stair above. The two A marks show where the section unfolds. B crosses the consultation table.')
    note(352,449,284,'Why the arrows point the same way','UP starts on the low flight. DOWN starts one flight over at the upper arrival. Both move toward the far landing, then reverse. The two runs are 4 ft apart on center. The upper plan stops the arrow at the opening.')
    note(672,449,291,'Two different questions','The current bench solids miss both stairs. A suspension rod enters the F1 turning space, some rear service strips are blocked, and both stairs have structural and headroom issues. The plans keep the existing layout.')
def view(j):
    return pickle.load(open(t/f'views{j}.pickle','rb'))
def stairpage(j):
    id='F'+str(j+1);rec=data['stairs'][id]
    page('02     /     F1' if not j else '03     /     F2', 'F1    /    Workstations below the high end of the stair' if not j else 'F2    /    The closest rack stands clear of the stair',
         ('Bays 5, 7 and 13 extend below F1 in plan. The arm at bay 5 clears the carriage by about 7.59 ft in the saved pose.' if not j else 'No fabrication bench or rack crosses the F2 footprint. The rear service test at bay 8 reaches the timber screen and its steel support.'))
    a,e,b,stair=local(j)
    area,obs,zones,sp,pad,mid,bays,furniture,floor=view(j)
    A=np.stack([e,b])
    T=lambda q:np.array([154,287])+8.35*(A@(np.array(q)-a))
    r=Polygon([a+e*x+b*y for x,y in [(-14,-18),(47,-18),(47,18.8),(-14,18.8)]])
    txt(32,125,'PLAN    /    Straightened to the axis of '+id,11,teal,True)
    txt(591,125,'PROJECTED SIDE VIEW    /    Parallel flights',11,teal,True)
    paint(floor.intersection(r),T,'#F1F5F6')
    for n,q in obs.items():
        if not (n.startswith('S-04') or 'stair' in n or 'upper-0' in n or 'linear-edge-gallery / steel' in n):paint(q.intersection(r),T,slate,slate)
    for k in rec['equipmentTests']:
        name='S-04 / studio '+k;bay=bays[name]
        for tag,color in [('front',pale),('rear',sand)]:
            region=bay[tag].intersection(r)
            paint(region,T,color,mint if tag=='front' else gold,.4)
            if tag=='rear':
                for n,q in obs.items():
                    if n.startswith('linear-edge-gallery /'):paint(q.intersection(region),T,hot,hot)
        for tag in ['work','rack']:
            paint(bay[tag].intersection(r),T,'#597180',ink,.55)
        spot=T(bay['A']+e*(1.26 if k=='5' else 0));txt(spot[0]-5,spot[1]+4,k,10,'#FFFFFF',True)
    for typ,zone in zones.items():paint(zone,T,'#8FCCEB',teal,.95,None,.3)
    for n,q in stair.items():
        if n.startswith('switchback tread'):paint(hull(q),T,None,teal,.33)
    low=union([hull(q) for n,q in stair.items()if n.startswith(('switchback','stair carriage')) and bounds(q)[0][1]<finish+7])
    paint(low.intersection(zones['lower']),T,'#F4BE85',gold,.5,None,.73)
    paint(pad,T,pale,mint,1.2)
    arrow(T(a-2.9*e),T(a+6.2*e),ink);arrow(T(a+4*b+10*e),T(a+4*b+.3*e),ink)
    if not j:dot(T(rec['hanger']['position']),3.2,hot)
    wire([(38,455),(121.5,455)],ink,1.4);txt(145,458,'10 ft',9,sub)
    key(208,458,mint,'Approach / operator');key(346,458,gold,'Service / low zone');key(470,458,hot,'Conflict')
    # Exact convex component silhouettes in the shared along-flight / height plane.
    Z=lambda p:np.array([662+9.5*p[0],447-9.5*p[1]])
    def proj(q):
        v=q.reshape(-1,3)
        return MultiPoint(np.column_stack(((v[:,::2]-a)@e,v[:,1]))).convex_hull
    for y,name in [(1.185,'+1.19'),(16.197,'+16.20'),(30.653,'+30.65')]:
        wire([Z((-3.5,y)),Z((30,y))],slate,.6,'[4 3]')
        txt(589,Z((0,y))[1]+3,name,10,sub)
    for n,q in stair.items():
        if n.startswith(('switchback','stair carriage','upper arrival','turning')):
            paint(proj(q),Z,teal if 'carriage' not in n else slate,ink,.28)
    eq={}
    for n,q in furn.items():
        if j or not n.startswith("S-04 / studio 5 /"):continue
        col=hot if n.endswith('hanger 242') else gold
        eq.setdefault(col,[]).append(proj(q))
    for col,geoms in eq.items():paint(union(geoms),Z,col,col,.45)
    wire([Z((-.5,finish+7)),Z((27,finish+7))],gold,.78,'[3 3]')
    txt(594,361,'7 ft test',9.5,gold)
    if j:txt(761,402,'No bench below F2',11,sub)
    txt(590,458,'Gold shows bay 5 only. Red marks its outer light hanger.' if not j else 'The low portion follows the steel and tread undersides.',9.6,sub)
    wire([(32,474),(968,474)],line)
    if j:
        note(32,496,285,'Clear of fixed furniture','Bay 11 is 3.89 ft from the stair in plan. The bay 8 rack is 3.91 ft away. The 3 ft front strips are clear. At bay 8 only 0.35 ft separates the rack and the nearest screen.')
        note(352,496,285,'Approach to F2','The full-width test pad is supported. The closest fixed bench component is 9.19 ft away. The prior 25.30 ft path to S2 includes the first step-off. A second path from F1 joins it.')
        note(672,496,288,'Passage below the stair','The earlier bent S2 route has a sampled minimum of 12.63 ft overhead. That route passes beneath a higher part of F2. Keep the 47.46 sq ft low zone out of the usable work area.')
    else:
        note(32,496,285,'Vertical separation','The bay 5 worktop shares 10.09 sq ft with F1 in projection. Its vertical gap to the nearest steel is 9.00 ft. The light channel clears by 4.37 ft. The hanger affects the turn above.')
        note(352,496,286,'Approach to F1','The closest rack, at bay 13, stands 1.02 ft outside the 3.80 × 3 ft test pad. The 3 ft center strip continues to the first riser. The previous path from the stair foot to S1 measures 39.55 ft.')
        note(672,496,288,'Occupied strips','Above the bay 5 front strip, the lowest stair steel is 10.96 ft above the finish. The bay 7 rear strip has at least 9.29 ft to steel. These dimensions exclude the machine operating reach.')

def iso():
    page('04     /     SPATIAL CHECK','Two flights share a landing, with different work areas below','Isolated geometry from the S015.1 model. The shell, floor finishes and ceiling are hidden here to expose the relationship between the stairs and equipment.')
    for j in range(2):
        x=32+480*j
        txt(x,128,['F1    /    Bays 13, 7 and 5','F2    /    Bays 8 and 11'][j],12,teal,True)
        pg.insert_image(f.Rect(x,132,x+455,478),filename=str(t/f'axo{j}.png'))
    wire([(32,479),(968,479)],line)
    note(32,501,285,'F1   /   Suspended lighting','The right-hand task light hangs near the outside of the landing. Its outer rod clears the landing solid by 0.17 ft but enters the wider turning test. See the enlarged plan on page 06.')
    note(352,501,285,'F2   /   Separate footprints','The workstations appear close in this view. The projection on page 03 shows the plan separation. At both stairs, the turning platform lacks a verified bearing detail.')
    note(672,501,290,'Both   /   Supports','Steel pieces flank the treads. At the foot, two pairs enter the floor build-up. Review the connection before relying on the modeled bearing. The model does not establish capacity.')
def openings():
    page('05     /     VERTICAL CLEARANCE','Low space under the first run and a ceiling across the return','Both stairs have the same rise and spacing. The drawing datums mark the source structure. The local finish is about 0.03 ft higher.')
    txt(32,130,'MEASURED PROFILE    /    F1 and F2 at the outer carriage',11,teal,True)
    a,e,b,stair=local(0)
    X=lambda q:np.array([86+22.5*q[0],385-q[1]*22.5])
    for y in [finish,finish+7]:
        wire([X((-1.9,y)),X((15.9,y))],gold,.85,'[4 3]')
    paint(box(-1.9,.65333,15.9,1.18458),X,light,teal)
    paint(box(-1.9,1.025,15.9,1.215),X,slate)
    for i in range(17):
        for n in ['switchback tread '+str(i),f'stair carriage {i}--1']:
            q=stair[n].reshape(-1,3);x=(q[:,::2]-a)@e
            g=box(x.min(),q[:,1].min(),x.max(),q[:,1].max())
            paint(g,X,slate if 'carriage' in n else teal,ink,.44)
            paint(g.intersection(box(-3,0,8,finish)),X,hot)
    txt(48,190,'7 ft above the finish',10,gold)
    txt(38,340,'Foot',10,sub)
    txt(399,343,'Finish +1.215 ft',10,sub)
    txt(34,399,'Red marks steel below finish. The screen is measured from the occupied surface.',10,sub)
    txt(590,130,'RETURN    /    Tread 42, transverse check',11,teal,True)
    for j in range(2):
        bands=u['stairs'][j]['runs'][42]['bands']
        X0=630;Y=244+j*121
        txt(591,Y-37,'F'+str(j+1),12,teal,True)
        for i,(offset,ids,ray,foot) in enumerate(bands):
            h=ray[0];y=Y-min(7,h)*11
            rect=f.Rect(X0+8*i,y,X0+8*i+7.75,Y)
            if rect.height>.001:pg.draw_rect(rect,fill=rgb(pale if h>=7 else sand),color=None)
            if any('ceiling' in r for r in ids):wire([(X0+8*i,Y+7),(X0+8*i+7.75,Y+7)],hot,3)
        wire([(X0,Y),(X0+304,Y)],ink)
        wire([(X0,Y-77),(X0+304,Y-77)],mint,.5,'[2 2]')
        for xx in [X0+32,X0+272]:wire([(xx,Y-80),(xx,Y+10)],teal,.65)
        txt(X0,Y+21,'-1.90',9.5,sub);txt(X0+145,Y+21,'Axis',9.5,sub);txt(X0+275,Y+21,'+1.90',9.5,sub)
    key(591,408,hot,'Ceiling in strip');key(719,408,mint,'7 ft test');key(823,408,teal,'3 ft width')
    wire([(32,426),(968,426)],line)
    note(32,449,286,'Undersides from the finish','Lower treads range from 0.21 to 14.66 ft clear. Each lower flight has 47.46 sq ft below the 7 ft screen including steel. The landing clears by 14.63 ft. The return and turning tread range from 14.66 to 29.12 ft, with steel as low as 14.30 ft.')
    note(352,449,285,'Where the steel meets the floor','The first two carriage bottoms sit at +0.501 and +1.057 ft, below the +1.215 ft finish. The retained base reaches down to +0.653 ft here. Confirm a recess, bearing and connection detail. Do not extend the landing into the wall return.')
    note(672,449,287,'The center ray misses the obstruction','The existing check sampled 38 strips across each tread. At +1.45 ft off axis, the ceiling is just 0.052 ft above tread 42 on each stair. Red marks the affected strips. Bar height shows the vertical ray up to 7 ft. Keep the ceiling and arrival revisions open.')
def hanger():
    page('06     /     LIGHTING OPTION','Move the suspension point clear of the F1 turn','Proposal only. Hold the stair and bay 5 light in place. Test a 1.25 ft shift along the light channel to carry the outer rod farther from the turn.')
    a,e,b,stair=local(0)
    area,obs,zones,sp,approach,mid,bays,furniture,floor=view(0)
    rec=data['stairs']['F1']['hangerTrial']
    for j in (0,1):
        x=32+480*j
        txt(x,129,['CURRENT    /    Hanger enters the turning test','PROPOSAL    /    Outer support shifted 1.25 ft'][j],12,teal,True)
        center=a+e*26.5+b*2
        T=lambda q:np.array([x+224,280])+26.4*np.array([e@(np.array(q)-center),b@(np.array(q)-center)])
        zone=Polygon([center+i*e+k*b for i,k in [(-7,-4.45),(7,-4.45),(7,4.45),(-7,4.45)]])
        for n,q in stair.items():
            if 'tread' in n:paint(hull(q).intersection(zone),T,light,slate)
        paint(zones['landing'],T,'#C3DEE8',teal,1)
        paint(mid,T,None,hot,1.15,'[4 2]')
        for n,q in stair.items():
            if n.startswith('rail'):paint(hull(q).intersection(zone),T,ink)
        left=T(next(xy.centroid.coords[0]for key,xy in furniture.items() if key.endswith('hanger 243')))
        old=T(rec['existing']);new=T(rec['test'])
        wire([left,old],gold,2.3)
        dot(left,2,gold)
        dot(old,4,hot if not j else slate)
        if j:
            wire([old,new],mint,2.3);dot(new,4,mint)
            wire([new,new+[30,-9],new+[70,-9]],mint,.7)
            txt(x+356,241,'Trial rod',10.5,mint,True)
        else:
            wire([old,old+[48,-15],old+[83,-15]],hot,.7)
            txt(x+340,215,'Rod 242',10.5,hot,True)
        arrow(T(a+20.6*e),T(a+23.7*e),teal)
        arrow(T(a+23.7*e+b*4),T(a+20.6*e+b*4),teal)
        txt(x+309,327,'2.40 × 7.80 ft',11,ink,True)
        txt(x+309,342,'existing landing',10,sub)
        wire([(x+300,331),(x+255,331)],sub,.65)
    key(32,424,teal,'Landing and direction');key(215,424,hot,'3 ft turn test');key(361,424,ink,'Rails');key(476,424,gold,'Light below');key(612,424,mint,'Proposed extension')
    wire([(32,441),(968,441)],line)
    note(32,464,288,'Where the rod would land','Move its center from X 1162.905, Z -2463.127 to X 1164.154, Z -2463.169. The new axis meets the ceiling at +24.985 ft. The extended channel retains at least 4.36 ft to the steel above.')
    note(352,464,285,'What the test resolves','The shifted rod clears the 3 ft test by 0.88 ft and the prior outward-shifted test by 0.58 ft. Confirm attachment, load, power and lighting coverage. This option is independent of the desk moves.')
    note(672,464,287,'What remains open on both stairs','A 3 ft sweep exceeds the 2.40 ft platform depth. The inner rails still intrude. The prior 0.60 ft extension is unapproved. Upper landings also need review at the floor finish and the F1 wall return.')

def proposals():
    page('07     /     EQUIPMENT OPTIONS','Three rear service strips meet screens','Proposal only. Move each table, jig and rack together toward the operator. Keep the light locations separate. Each plan uses the local rack axis.')
    for j,i in enumerate([5,12,8]):
        x=32+320*j
        a=int(i==8)
        row=data['stairs']['F'+str(1+a)]['equipmentTests'][str(i)]
        option=row['trialOnly'];delta=option['groupShift']
        _,obs,_,_,_,_,bays,_,_=view(a)
        bay=bays['S-04 / studio '+str(i)]
        A=bay['A'];U=bay['U'];V=bay['V']
        txt(x,132,'F%d     /     BAY %02d'%(1+a,i),12,teal,True)
        for k in (0,1):
            X=x+142*k
            txt(X,157,['CURRENT','TRIAL'][k],10,sub,True)
            T=lambda q:np.array([X+66,254])+10*np.array([U@(np.array(q)-A),-V@(np.array(q)-A)])
            window=Polygon([A+U*l+V*r for l,r in [(-6.4,-7.1),(6.4,-7.1),(6.4,8.8),(-6.4,8.8)]])
            def pos(z):return translate(z,*delta) if k else z
            paint(pos(bay['rear']),T,sand,gold)
            paint(pos(bay['front']),T,pale,mint)
            for name,q in obs.items():
                if name.startswith('linear-edge-gallery /'):
                    paint(q.intersection(window),T,slate,sub)
                    paint(q.intersection(pos(bay['rear'])),T,hot,hot)
            for tag in ['rack','work']:paint(pos(bay[tag]),T,'#556F7D',ink)
            if k:arrow((X+119,254),(X+119,254+option['travel']*10),mint)
            txt(X,346,'%.2f ft  rear gap'%(row['existingRackGap'] if not k else option['rackGap']),11,sub if not k else mint,True)
        txt(x,374,'Trial move    %.2f ft'%option['travel'],13,teal,True)
        para(x,392,273,'The relocated front strip stays %.2f ft from the earlier route corridor. The equipment and both strips miss that corridor.'%option['frontToRoute'],10.4)
    key(32,454,slate,'Screen / support');key(190,454,hot,'Blocked rear strip');key(357,454,gold,'2 ft service test');key(517,454,mint,'3 ft operator test');key(686,454,sub,'Bench and rack')
    wire([(32,471),(968,471)],line)
    note(32,493,288,'Before relocating anything','All seven front tests clear the fixed model at 7 ft high. Each tray lip is only 1.41 ft from its table edge. Moving the group preserves that gap. Check whether people must work between them.')
    note(352,493,286,'Prefer the smallest change','Retain the current benches if service is possible from the front. If rear access is needed, test the offsets above with the equipment supplier. Check light coverage, cables and neighboring activities.')
    note(672,493,288,'Limits of this option','These are static end positions. No machine reach, moving guards, open drawers, tools or removal paths are specified. Neither the equipment tests nor the routes establish safe operation.')
def record():
    page('08     /     EVIDENCE AND REVIEW','What was measured and what still needs a decision','Source geometry controls the drawings. The furniture and light options are separate tests. The saved models and the earlier presentation remain intact.')
    txt(32,131,'REGISTRATION    /    Project feet',12,teal,True)
    txt(514,131,'PACKAGE CHECKS    /    22 × 11 inches',12,teal,True)
    def row(x,y,label,body,w=299):
        txt(x,y,label,10.8,ink,True)
        last=para(x+128,y,w,body,10.5)
        assert last-y<62,(label,last-y)
    row(32,158,'Source match','Matched 1,458 named parts to local triangles from Southern.glb. The largest vertex difference was 0.000112 ft or less. Original clusters 5012c4a1 and 9071c4ff remain unchanged.')
    row(32,225,'Solid tests','Compared footprints, height bounds and convex part intersections. Positive interior radius above 0.0005 ft counts as penetration. Gaps use conservative vertical bounds over shared footprints.')
    row(32,292,'Headroom','Checked triangles between finish and 7 ft above it. Tested a 3.80 × 3 ft pad at each foot and the center 3 ft to the first riser. Three rays at each threshold found 23.77 ft to the ceiling.')
    row(32,359,'Work zones','Ground bays 2, 5, 7, 12 and 13 at F1 and 8 and 11 at F2. The 3 ft operator and 2 ft service strips are design probes. The 7 ft height follows the earlier project test. No code finding is made.')
    row(514,158,'Plan and section','The 20 ft bars measure 135, 36 and 45 pt on Board 01, 180 pt on Board 02 and 69 pt on the Board 03 locator. Dimensions apply at 100% print size. The perspective is unscaled.')
    row(514,225,'Print and Preview','Three pages in order. Each print PNG matches its PDF at 6600 × 3300. WebP files are 3300 × 1650. Minimum placed resolutions are 320, 320 and 300 ppi. Boards 02 and 03 retain the previous file hashes.')
    row(514,292,'Native layouts','The extracted INDD and IDML files reopened with 26 working links. All 90 text frames have no fill, stroke, shading, glow or shadow. No overset. Hiding text left matching drawing layers.')
    row(514,359,'Type and alignment','Changeling Neo at 30 pt on baseline 52 and 9 pt on baseline 772. Arial for the remaining copy. InDesign also lists Myriad Pro as installed. The three plan images match the earlier package.')
    wire([(32,420),(968,420)],line)
    note(32,447,444,'Architectural review','Confirm suspension and service needs before moving any equipment. Both turns, bearing details, upper arrivals and tread 42 remain open. The earlier S1 and S2 paths do not establish independent exit routes. N4 clearance, core choice, program displacement, facade changes, landscape, access and grades are still pending.')
    note(514,447,447,'Evidence to retain','See Coordination.json for the local and parent hashes, element pairs and trial coordinates. The earlier S015.1 record documents the strip checks on pages 1, 2 and 10 and the ground routes on page 6. The prior section comparison records the restored view depth and retained upper opening.')
    txt(32,550,'Equipment review reference     /     OSHA 1910.212, general machine guarding requirements',10,teal)
    pg.insert_link(dict(kind=f.LINK_URI,**{'from':f.Rect(32,536,458,555)},uri='https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.212'))
    txt(514,550,'Source files     /     S015-Southern-Corner.glb   +   Southern.glb   +   Study.json',10,teal)
if __name__=='__main__':
    before();stairpage(0);stairpage(1);iso();openings();hanger();proposals();record()
    pdf.set_metadata({'title':'Southern Corner / F1 and F2 / Coordination record'})
    pdf.save(out/'S015-Record.pdf',garbage=4,deflate=True)
    for page in pdf:
        page.get_pixmap().save(t/f'tech{page.number}.png')
        page.get_pixmap(matrix=f.Matrix(.65,.65)).save(t/f'sm{page.number}.png')
        for span in page.get_texttrace():
            assert page.rect.contains(f.Rect(span['bbox']))
    print('review sheets',len(pdf))