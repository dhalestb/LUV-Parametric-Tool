from draw import *
from pypdf import PdfWriter
temp=Path('tmp/pdfs');temp.mkdir(parents=True,exist_ok=True)
g=Page(temp/'Study.pdf',1584,792)
Access=read('Access');floors=read('Floors');cuts=read('B1-cuts',temp);studies={i:old(i)['study'] for i in ids}
num=1
def start(title,side,note):
 global num
 num+=1
 g.box(0,0,1584,792);g.label(36,742,title,27);g.label(1548,743,side,12,G,1)
 g.line([(36,725),(1548,725)],M)
 g.line([(36,65),(1548,65)],M)
 g.label(36,36,'THE INTERFACE     /     MIAMI INNOVATION EXCHANGE',10,G)
 g.label(383,36,note,10.5)
 g.label(1548,36,'%02d'%num,12,G,1)
def end():g.c.showPage()
def txt(x,y,lines,size=11,lead=17,col=W):
 for i,t in enumerate(lines):g.label(x,y-i*lead,t,size,col)
def head(x,y,t):g.label(x,y,t,13,G)
def person(x,y,s):
 g.dot(x,y+5.35*s,.37*s,G)
 g.line([(x-.35*s,y),(x,y+2.6*s),(x+.4*s,y)],G,.26*s)
 g.line([(x,y+2.5*s),(x,y+4.8*s)],G,.62*s)
 for u in [-1,1]:g.line([(x,y+4.4*s),(x+u*.55*s,y+2.8*s)],G,.2*s)
def cross(p,size=4):
 x,y=g.pt(p)
 for sign in [-1,1]:g.line([(x-size,y-sign*size),(x+size,y+sign*size)],K,3.6);g.line([(x-size,y-sign*size),(x+size,y+sign*size)],G,1.6)
def code(p,t,r=10):
 x,y=g.pt(p);g.dot(x,y,r+.9,K);g.dot(x,y,r,G);g.label(x,y-r*.31,t,r*.89,K,.5)
def mat(k):
 if k=='glass':return ice,1.55
 if k in ['steel','stair','guard']:return G,.79
 if k in ['retained','wall','roof','floor','walk','limestone','partition']:return W,.75
 if k in ['groundcover','frond','canopy']:return B[3],.33
 return M,.35
def linework(groups,fn,bounds):
 x,y,w,h=bounds
 for k in sorted(groups,key=lambda k:mat(k)[1]):
  pts=np.array(groups[k])
  if not pts.size:continue
  result=fn(pts)
  x0,y0=np.min(result,axis=1).T;x1,y1=np.max(result,axis=1).T
  keep=(x1>x)&(x0<x+w)&(y1>y)&(y0<y+h)
  if keep.any():g.path(result[keep].tolist(),mat(k)[0],None,mat(k)[1])
def cutplan(n,level,box):
 origin=np.array(g.pt([0,0]))
 linework(cuts[n][str(level)],lambda a:origin-a[:,:,::-1]*g.s,box)
def floorfill(f):
 g.shape(f['rings'],'#073C52',W,.6);g.shape(f['program'],B[1]);g.shape(f['coreRings'],G,K,.5);g.shape(f['serviceRings'],M);g.shape(f['reserveRings'],None,G,1.1,(2,2))
def scene(detail=False,box=None):
 for n,m in models.items():
  g.shape([m['polygon']],K,M,.6)
  for f in old(n+'-organization')['features']:
   if 'lobby' in f['id']:g.shape(f['rings'],B[2],M,.45)
  for q in m['landscape']['terraces']:g.shape(q['rings'],B[1],ice,.55)
  for z in m['landscape']['beds']:g.shape(z['rings'],B[3],M,.45)
  for f in floors:
   if f['name']==n and f['level']<2:
    floorfill(f);g.shape(f['flow'],B[4])
   if f['name']==n and f['level']>2:g.shape(f['rings'],None,M,.75,(4,3))
  for space in m['regions']:
   if space['suspended']:g.shape(space['footprint'],None,G,1,(5,3))
  if detail:cutplan(n,1.185,box)
 g.court()
 for n in names:
  for door in Access[n]['doors']:
   g.trace(door['path']+[door['outside']],K,3.1);g.trace(door['path']+[door['outside']],W,1.5)
   g.trace(door['publicProposal'],G,1.35,(5,3))
   for b in door['onward']['breaks']:cross(b['point'],3.4)
   code(door['target'],door['id'],9)
  for s in Access[n]['samples']:
   if s.get('priorGap'):cross(s['bay'],5)
def legend(y):
 for i,(t,c) in enumerate([('Program',B[1]),('Lobby',B[2]),('Planting',B[3]),('Core',G),('Support',M),('Travel band',B[4]),('Glass',ice),('Upper edge',M),('Exit approach',W),('Street test',G),('Break',G),('Exit',G)]):
  x=40+i*126
  if i<6:g.box(x,y-1,21,10,c,M,.3)
  elif i<10:g.line([(x,y+4),(x+22,y+4)],c,1.6,(4,2) if i in [7,9] else ())
  elif i==10:
   for j in [-1,1]:g.line([(x+5,y+4-j*5),(x+15,y+4+j*5)],c,1.6)
  else:g.dot(x+12,y+4,8,G);g.label(x+12,y+1,'N1',7,K,.5)
  g.label(x+30,y,t,10)
start('Two arrivals, one waterfront','SITE AND STUDY LOCATOR    /    1 IN = 55 FT','The planted walk ties the crowns together. Its crossing sits between the street approach and the turning head.')
g.plan(590,395,1210,-2140,55)
q=read('Site');p=np.array(q['positions']).reshape((-1,3))
for f in np.array(q['indices']).reshape((-1,3)):g.shape([p[f][:,[0,2]]],'#102029','#102029',.3)
g.label(585,687,'STREET     /     MODEL NORTH TO LEFT',10,M,.5);g.label(580,126,'BISCAYNE BAY',11,ice,.5)
scene()
for k,st in studies.items():
 g.shape([st['outline']],None,G,1.6)
 u,vv=g.pt(st['outline'][1]);g.label(u+2,vv+6,k,11,G,0,True)
g.bar(43,133,100)
for x,t in [(246,'NORTHERN'),(905,'SOUTHERN')]:g.label(x,648,t,15,W,.5,True)
head(1196,671,'CLIENT C    /    8 AM TO 10 PM')
txt(1196,640,['Waterfront Work-Leisure Workplace','400–500 workday users, focused and shared work.','About 800 at the evening bay gathering.','About 1,500 badge holders and visitors in all.','Turnover and simultaneous loads need confirmation.'],11,19)
head(1196,509,'THREE SPATIAL TESTS')
txt(1196,478,['S015    Corner    /    Clinical review near fabrication','N072    Edge    /    Consultation facing the water','N008    Internal    /    Software commons','Gold rectangles locate the working section windows.'],11,19)
head(1196,352,'GROUND KEY    /    1 IN = 20 FT')
for i in range(2):
 for j in range(2):
  g.box(1196+146*i,264-60*j,144,58,B[i+j]);g.label(1268+146*i,284-60*j,'NS'[i]+str(j+1),14,W,.5)
txt(1196,172,['Street row 1, bay row 2. Match at X 1196, Z −2142 ft.','Reference ground only. Parcel limits need a survey.'],10,17,M)
legend(87);end()
for i in range(2):
 for j in range(2):
  tile='NS'[i]+str(j+1)
  start('Ground floor    /    '+tile,'1:240    /    1 IN = 20 FT    /    PRINT AT 100%', ['The street gallery gives direct approaches, but the ground mesh ends before the public way.','The plate sits behind the garden edge. Its two stair routes converge at N3.','The two nearest gallery doors are only 38 ft apart. The long alternative still crosses planting.','The lobby reaches the court through a narrow threshold. Its streetward route needs a graded return.'][2*i+j])
  box=(36,120,1512,592);g.clip(*box);g.plan(792,416,1196+(-78 if not j else 78),-2142+(198 if not i else -198),20)
  scene(True,box)
  for n in names:
   for q in models[n]['regions']:
    if q['level']<2:
     pos=np.mean(np.vstack(q['footprint']),axis=0)
     g.label(*g.pt(pos),q['id'],9,W,.5,True)
  g.end();g.box(*box,None,M)
  g.box(39,122,217,24);g.bar(48,131,40)
  g.label(800,130 if not j else 697,'MATCH   /   '+'NS'[i]+str(2-j),9,G,.5,True)
  g.label(1478 if not i else 101,410,'MATCH   /   '+'SN'[i]+str(j+1),9,G,.5,True)
  g.label(1541,130,'Open steps in blue    /    dashed gold enclosure = suspended room or reserve    /    wall cut +5.02 ft',9,M,1,True)
  legend(87);end()
start('A wider threshold','TERRACE CROSSING    /    1 IN = 5 FT','A change in paving keeps the vehicle lane intact. Stair flights still interrupt the route between the two crowns.')
for j in range(2):
 x=36+j*770;g.plan(x+369,467,1144,-2126,5)
 g.clip(x,250,738,425)
 g.shape(V['outline'],'#172127',M);g.shape([R['after'] if j else R['before']],B[1],G,1.4)
 for p0 in R['pins']:g.dot(*g.pt(p0),.3*g.s,W)
 line=R['line'] if j else read('Walk',a)['line']
 g.trace(line,B[3],4*g.s);g.trace(line,K,2.9);g.trace(line,W,1.4,(6,3))
 for pp in L['ramps']:g.trace(pp['points'],M,5*g.s)
 for x1,x2,z,txt0 in [(1133.451,1130.55 if j else 1135.723,-2139,'2.90 ft inside' if j else '2.27 ft outside'),(1150.85 if j else 1150,1144.831,-2113,'6.02 ft' if j else '5.17 ft')]:
  u,vv=g.pt([x1,z]);u2,v2=g.pt([x2,z]);g.line([(u,vv),(u-60,vv),(u-60,v2),(u,v2)],G,1.1);g.label(u-64,(vv+v2)/2,txt0,11,G,1,True)
 g.end();g.box(x,250,738,425,None,M)
 g.label(x+10,687,['01    /    INHERITED WALK','02    /    PROPOSED PAVING'][j],12,G)
 g.label(x+368,260,'26 ft drive',11,W,.5,True);g.bar(x+12,266,5)
txt(36,222,['White dots mark 0.6 ft posts at 5 ft centres. The blue band follows a 4 ft walking width.','At Z −2139 the line meets X 1133.45. The previous paver edge began at X 1135.72.','The warning strip and common paving seam move locally. The drive keeps its elevation.'],12,21)
txt(806,222,['7.96 ft² of drive finish changes to crossing finish at +1.303 ft. The warning strip rises 0.02 ft.','Centreline to nearest post face measures 2.35 ft south and 2.18 ft north.','Across 41 traces, the smallest sampled margin inside paving is 0.39 ft along X.'],12,21)
head(36,122,'THE APPROACH REMAINS STEPPED')
txt(36,95,['Keep the 120 ft hammerhead, 28 ft corner radii and service bay provisional. Verify swept turns, drainage at the low point, apron grading and structural loading. The 2 ft guide shows study intent only.'])
end()
start('From crown to crown','UNFOLDED WALK SECTION    /    SOUTH TO NORTH','The two ramp lanes climb to T2. Neither resolves the last 4.8 ft rise from T2 to the crown.')
def profile(points,x,y,sx,sy):
 pts=[(x+t*sx,y+(h-.653)*sy) for t,_,_,h in points]
 g.path([[(x,y),*pts,(pts[-1][0],y)]],None,B[1],.6,True);g.line(pts,W,1.2)
 return pts
head(36,678,'01    /    STEPPED LINE    ·    HORIZONTAL 1 IN = 18 FT    /    VERTICAL 1 IN = 4 FT')
profile(R['profile'],50,434,4,18)
for t,tag in [(4,'S  +9.94'),(78,'T2  +5.14'),(196,'T1  +3.22'),(236,'DRIVE  +1.30'),(272,'T1  +3.22'),(315,'T2  +5.14'),(361,'N  +9.94')]:
 y=434+(min(R['profile'],key=lambda q:abs(q[0]-t))[3]-.653)*18
 g.label(50+t*4,y+19,tag,10,G,.5)
for t in range(0,361,30):g.label(50+t*4,414,'%d ft'%t,9,M,.5)
for k,r in enumerate(R['ramps']):
 x=40+k*765
 head(x,358,['02    /    SOUTH RAMP','03    /    NORTH RAMP'][k]+'    ·    1 IN = 6 FT')
 profile(r['profile'],x,226,12,12)
 for t,h in [(10,2.063),(27,3.223),(44,4.30)]:person(x+12*t,226+(h-.653)*12,12)
 for t,tag in [(11,'24 ft at 8%'),(27.5,'6 ft rest'),(43,'24 ft at 8%')]:g.label(x+12*t,205,tag,10,M,.5)
 txt(x,172,['Nominal width 5 ft. Total run %.1f ft. End flats about 0.5 and %.1f ft.'%(r['length'],r['length']-54.5),'Four-foot centre band sampled at three offsets. Minimum overhead %.1f ft.'%Access['Southern']['outdoor']['ramp'+str(k)]['headMin'],'Near-edge raster probes include %d misses and %.2f ft jumps. Confirm the outer landings.'%(r['missing'],r['step'])],11,17)
txt(40,90,['Each crown flight is 6 ft wide with ten 0.48 ft steps. On the walk 140 lateral probes miss the reference elevation at steps. Overhead readings above the first foot start at 11.46 ft. Clear headroom and guards need field review.'],10,15,M)
end()
start('Across the service drive','STRAIGHT SECTION    /    X 1145 FT    /    1 IN = 8 FT','The walk reaches the drive at grade. A separate landing is needed before a step-free route can turn toward either crown.')
head(36,674,'NORTH BANK')
g.label(1548,674,'SOUTH BANK',13,G,1)
box=(36,368,1512,270);g.clip(*box)
linework(cuts['Court']['lines'],lambda a:a*9+[792,385],box)
g.end()
g.line([(36,390.88),(1548,390.88)],M)
for sign in [-1,1]:
 x=792+sign*117;g.line([(x,397),(x,518.227)],G,1,(5,3))
g.line([(675,518.227),(909,518.227)],G,1,(5,3))
g.label(792,535,'26 ft × 13.5 ft study envelope',12,G,.5)
for x in (700,860):person(x,397,9)
g.s=9;g.bar(42,358,10)
g.label(792,362,'Road and crossing    +1.303 ft',11,ice,.5)
for j,(name,t1) in enumerate([('NORTHERN','58.3'),('SOUTHERN','41.4')]):
 x=36+j*768;head(x,307,name+' FRONTAGE    /    '+t1+' FT AVAILABLE')
 txt(x,275,[
 'The 21 ft T1 landing branches into the narrower approach. The four-foot trace uses stairs.',
 ['The north ramp reaches T2, with its final flat about 1.3 ft long.','The south ramp reaches T2, with its final flat about 2.3 ft long.'][j],
 ['The crown stair has 1.32 ft treads and a nominal 6 ft width.','The turning flight has 1.14 ft treads and a nominal 6 ft width.'][j],
 'Check the full turning area, end rails, drainage and the return to the building.'],11.5,21)
txt(36,150,['The two edges touch the connecting strip over 91.2 ft. About 51.4 ft is flush before the local stair caps. The lower garden pockets frame seating beside the timber platforms.','At the street, the apron changes about 2.22 ft in 27 ft. Retain a dry pedestrian landing outside the swept turn. The section shows the model cut and a provisional clear volume.','Client C needs work access during the day and a public-facing gathering edge after work. Keep both independent from the vehicle turning head.'],11.5,21,M)
end()
start('Eight thresholds','EXTERIOR ROUTES    /    STREET CONNECTIONS','S3 clears the lobby but meets the raised court. The alternate line also needs a graded connection.')
box=(36,254,640,440);g.clip(*box);g.plan(356,474,1088,-2204,22);scene()
s3=Access['Southern']['doors'][2]
g.trace(s3['test']['q'],ice,2,(3,2));cross(s3['test']['first']['point'],7);code(s3['target'],'S3')
g.end();g.box(*box,None,M);g.bar(50,269,20)
head(710,666,'FROM ROOM TO STREET    /    DISTANCES IN FEET')
def row(xs,y,vals,col=W,size=10.5):
 for x,t in zip(xs,vals):g.label(x,y,str(t),size,col)
xs=[710,778,858,952,1045,1132,1235]
row(xs,625,['Door','Width','Interior','Landing','Onward','First break','Onward screen'],ice)
for i,q in enumerate([x for n in names for x in Access[n]['doors']]):
 b=q['onward'].get('first');y=585-i*33
 row(xs,y,[q['id'],'%.2f'%q['w'],*['%.1f'%q[k]['length'] for k in ['local','landing','onward']],'%.1f'%b['at'] if b else '—',('Site edge or rise' if b and 'gap' in b['why'] else 'Court grade transition' if b else 'To test endpoint')],G if b else W)
 g.line([(710,y-9),(1538,y-9)],B[0])
txt(710,305,['Solid white to landing. Gold dashes continue to proposed endpoints. Crosses mark additional breaks.','3 ft width and 7 ft head screen at 0.35 ft intervals. Five support probes. Local rises over 0.29 ft flagged.','N3 and N4 converge on one exterior line. S1 and S2 reach the test endpoints only 38.1 ft apart.'],11,18)
head(36,214,'S3    /    1 IN = 22 FT')
txt(36,183,['The initial 22 ft landing clears. At 1.74 ft beyond it the edge meets a raised surface.','The line continues through banks and planting up to +7.84 ft. The cyan alternative','first breaks 24.79 ft from the door. Reserve a level return before the planted edge.','Test again with the street apron and an independently surveyed grade.'],11,19)
head(710,214,'REMOTE PAIRS    /    TARGET 149 FT')
for j,n in enumerate(names):
 txt(710,177-j*47,[n+'     '+'     /     '.join('%s   %.1f'%(x['pair'],x['d']) for x in Access[n]['pairs'])],10.5)
end()
start('Which rooms have a choice?','INTERIOR ROUTE SCREEN    /    SPRINKLERED STUDIO ASSUMPTION','Four doors on each building do not guarantee a second route from a work bay.')
for j,n in enumerate(names):
 x=36+j*763;z=Access[n];head(x,678,n.upper()+'    /    ASSIGNED WORK AREAS')
 xs=[x+i for i in (0,65,320,387,473,566,655)]
 row(xs,642,['Zone','Program','Tests','To door','Two doors','Longest¹','Pairs²'],ice)
 for i,b in enumerate(models[n]['regions']+([dict(id='S-VV',title='Open lobby arrival')] if j else [])):
  ss=[s for s in z['samples'] if s['room']==b['id']];vals=[s['options'][0]['travel'] for s in ss if s['options']]
  row(xs,609-i*26,[b['id'],b['title'][:43],len(ss),len(vals),sum(len(set(x['id'] for x in s['options']))>1 for s in ss),'%.1f'%max(vals) if vals else '—',sum(any(x['screen'] for x in s['pairs']) for s in ss)],W if len(vals)==len(ss) else G)
 if j:
  txt(x,369,['S1 and S2 are only 38.1 ft apart. The last shared sampled point on the paired paths','falls within 80 ft, but no pair meets the studio separation criterion.'],10,16,M)
 head(x,275,'STAIRS    /    ROUTE LENGTH AND DOWNSTREAM LINKS')
 for i,t in enumerate(z['stairs']):
  row([x,x+116,x+248,x+408],246-21*i,['Flight '+str(i+1),'%.1f ft path'%t['run'],'%.1f ft head sample'%t['head'] if t['head'] else 'Open above',', '.join(q['id']+'   %.1f ft'%q['travel'] for q in t['links']) or 'Landing link unresolved'])
txt(36,134,['¹ Longest shortest traced interior path in feet. The 300 ft target excludes street proposals here. Origin is a reachable point in the same room near the bay. N-12 uses a suspended-room proxy.','² Pair screen requires two doors 149 ft apart, last shared sampled point within 100 ft, separate stairs where needed and both routes within 300 ft. No pair passed. Confirm full independence and capacity.','The earlier ground gaps remain at N-03, S-01, S-02 and two S-03 samples. Gallery stair paths exist, but their lower landings lack a verified route to a door. Duplicate Southern flight records count once.'],10.5,19,M)
end()
def planfit(box,rings,pad=15):
 x,y,w,h=box;q=np.vstack(rings);u,v=np.ptp(q,axis=0)
 g.plan(x+w/2,y+h/2,*((q.min(0)+q.max(0))/2),72*max(u/(h-2*pad),v/(w-2*pad)))
def drawpaths(f):
 n=f['name'];q=Access[n];rooms=[b['id'] for b in models[n]['regions'] if b['level']==f['level'] and not 'lobby' in b['source']]
 for s in q['samples']:
  if s['room'] not in rooms:continue
  for item in s.get('partials',s['options']):g.trace(item['path'],W,.6)
  if not s['options']:cross(s['bay'],4)
  else:g.dot(*g.pt(s['point']),1.7,ice)
 for i,t in enumerate(q['stairs']):
  if (t['level']>20)!=('gallery' in f['use']):continue
  g.trace(t['path'],G,1.6)
  code(t['upper'] if f['level']>2 else t['lower'],'F'+str(i+1),7)
 if f['level']<2:
  for d0 in q['doors']:code(d0['target'],d0['id'],7)
def fmt(x):return f'{x:,.1f}'
for i,f in enumerate(floors):
 n=f['name']
 start(n+'    /    '+f['use'],'FLOOR +%.3f FT    /    CORE STUDY'%f['level'],[
 'Concentrating service rooms beside the gallery stairs cuts through the primary work aisles.',
 'The broad plate accommodates new service bays, but the raised court still interrupts discharge.',
 'The consultation stair preserves a local connection. Both lower links lead to the same exit.',
 'The upper gallery is already occupied. Its narrow returns make even small core additions consequential.',
 'Moving service bays away from the existing stair approaches protects more of the fabrication route.',
 'Two upper portions rely on lower landing connections that remain unresolved.'][i])
 for j,label in enumerate(['EXISTING    /    TRACED PATHS','A    /    EXISTING CONNECTIONS','B    /    DISTRIBUTED CORES']):
  x=36+j*508;box=(x,360,496,294);head(x,677,label)
  g.clip(*box);planfit(box,f['rings'],24);floorfill(f);g.shape(f['flow'],B[4])
  if j:
   o=f['options']['AB'[j-1]]
   for k in o['pods']:
    g.shape([k['ring']],G if k['both'] else M,K,.8)
  else:cutplan(n,f['level'],box)
  drawpaths(f)
  g.end();g.box(*box,None,B[1]);g.bar(x+8,369,20)
  if j==0:
   for ii,(tag,k) in enumerate([('Gross','gross'),('Net program','net'),('Core','core'),('Support','service'),('Travel outside program','circulation'),('Remaining','remaining'),('Travel within net¹','insideNet'),('Core share (%)','pct'),('Gap to 20%','shortfall')]):
    row([x,x+345],321-20*ii,[tag,fmt(f[k])],W,11)
  else:
   for ii,(tag,k) in enumerate([('Additional reservation','added'),('Test core share (%)','pct'),('Net program displaced','netLost'),('Travel band affected¹','flowLost'),('Samples with affected path','routesTouched'),('Open-ray area²','sky'),('High space affected²','tall'),('Under 7 ft²  /  low headroom','short'),('Independent pairs retained','unaffectedPairs')]):
    row([x,x+345],321-20*ii,[tag.replace('Under 7 ft²  /  low headroom','Low headroom area²'),fmt(o[k])],W,11)
   g.label(x,133,'     '.join('%d × %d ft    (%d)'%(w,h,sum(p['w']==w for p in o['pods'])) for w,h in [(12,18),(10,14),(8,10)]),10,G)
 txt(36,108,['All areas in ft². Gold shows existing and stacked core space. Gray shows support and single-floor reservations. White routes end at a door or flight. Crosses mark unresolved bay connections.','¹ Three-foot bands inside rooms stay in net program. ² Two-foot grid estimates within proposed cores. See the comparison sheet for daylight, headroom and volume limits.'],10,17,M)
 end()
start('Two ways to reserve the core','PROGRAM TRADE-OFFS    /    AREA IN FT²','Test fewer distributed bays first. Its lower route impact still comes at a large cost to occupied space.')
head(36,674,'UNCHANGED FLOOR ENVELOPES    /    50,834.4 GROSS    ·    42,235.5 NET PROGRAM    ·    2,531.5 CORE')
xs=[36,295,415,570,708,842,985,1110,1252,1390]
row(xs,628,['Floor','Gross','Existing core','To 20%','A core','B core','A net loss','B net loss','A paths hit','B paths hit'],ice,11)
for i,f in enumerate(floors):
 A,B0=f['options'].values()
 row(xs,592-30*i,[f['name']+' / '+f['use'],*[fmt(u) for u in [f['gross'],f['core'],f['shortfall'],f['core']+A['added'],f['core']+B0['added'],A['netLost'],B0['netLost']]],A['routesTouched'],B0['routesTouched']],W,11)
g.line([(36,420),(1548,420)],M)
row(xs,398,['All envelopes','50,834.4','2,531.5','7,635.4','10,595.5','10,599.5','8,022.9','7,954.3','59','34'],G,11)
head(36,350,'A    /    GROW AT THE EXISTING STAIRS')
head(808,350,'B    /    REDISTRIBUTE TOWARD GAPS')
txt(36,318,['Cluster new service and shaft reservations near current flights. Match any upper bay to the lower plate.','This adds 8,064 ft² and touches 231 ft² of travel. About 1,272 ft² has a clear outward ray,','1,556 ft² has at least 16 ft overhead or open sky and 1,056 ft² reads below 7 ft.'],11,18)
txt(808,318,['Keep the three selected fields clear. Favour underserved bays and minimise blocked travel.','This adds 8,068 ft² and touches 160 ft² of travel. The same tests give 1,052 ft² with an open ray,','1,160 ft² of high space and 1,056 ft² below 7 ft. Refine for clearance before moving services.'],11,18)
head(36,229,'BOUNDARIES AND LIMITS')
txt(36,200,['Existing core = projected treads, landings and lift footprints clipped to each envelope. Support excludes core. Net rooms exclude both. Trace unions count only once. The reserve overlaps these categories.','Test rectangles lie fully within the plate and avoid existing cores and support. Stacked bays reserve potential lift or stair space, single-storey bays reserve washrooms, plant or risers. No room has been reassigned.','The same-level ground projections and vertically stacked levels are separate floor areas. Two-foot probes screen new bays for clear height and an unobstructed 35 ft upward sightline in four directions.','Clear-ray readings include opaque-glass mesh hits and furniture. They estimate exposure only. Confirm real daylight, structural grid, services, double-height edges and usable clearances before adopting any bay.','Both layouts require displaced work to be recovered. Neither establishes independent access. Existing source caps stay at 60, 40 and 20 ft per polygon. Centralized assessments remain pending.'],11,21)
end()
def section(key,box,start,feet,height):
 x,y,w,h=box;scale=min(w/feet,h/height);data=cuts[key]
 g.clip(*box)
 for lev in ([1.185,30.653] if key.startswith('S') or 'Glass' in key else [1.403,10.653]):
  Y=y+(lev+1)*scale;g.line([(x,Y),(x+w,Y)],B[3],.6,(5,4))
 linework(data['lines'],lambda a:(a-[start,-1])*scale+[x,y],box)
 g.end();g.box(*box,None,B[1]);g.s=scale
 return scale
for i,key in enumerate(ids):
 st=studies[key];name='Southern' if i==0 else 'Northern'
 start(key+'    /    '+['Clinical review','Waterfront consultation','Software commons'][i],st['type'].upper()+'    /    WORKING PLAN AND SECTION',[
 'The corner stair turns behind the lower enclosure. Protect the dry clinical exchange from fabrication traffic.',
 'The consultation stair cuts across the plate. Preserve views out while testing a second route from the mezzanine.',
 'The open stair draws the commons toward N001. Keep its sightline clear of new service rooms.'][i])
 box=(36,156,676,491)
 head(36,678,'GROUND CUT    /    '+', '.join(st['rooms']))
 g.clip(*box);planfit(box,[st['outline']],21);scene(True,box)
 for cell in st['field']:g.shape([cell],None,G,1.3)
 g.shape([st['outline']],None,G,1.1,(5,3))
 t=cuts[key];p=np.array(t['p']);u=np.array(t['u'])
 g.trace([p-35*u,p+65*u],G,1,(6,3))
 flight=[(a,c) for a,b,c in st['stair']['points']]
 g.trace(flight,K,3.4);g.trace(flight,ice,1.8)
 code(p,'A',9);code(flight[-1],'B',9)
 g.end();g.box(*box,None,B[1]);g.bar(47,135,20)
 head(756,678,'SECTION A    /    FIRST FLIGHT')
 scale=section(key,(756,283,792,360),-25,108 if i==0 else 82,48 if i==0 else 34)
 for lv,tag in [(1.185 if not i else 1.403,'Ground'),(30.653 if not i else 10.653,'Upper' if not i else 'Mezzanine')]:
  g.label(1536,286+(lv+1)*scale,tag+'    +%.2f'%lv,10,ice,1,True)
 person(756+25*scale,283+scale*(2.185 if not i else 2.403),scale)
 g.bar(756,266,10)
 txt(756,230,[
 'White cut lines show floors, roof and wall structure. Cyan shows glass. Gold marks metalwork, stairs and scale figure.',
 'A marks the lower connection. B locates the upper landing in plan. Section follows the first run only.',
 ['The flight continues on a return outside this plane. Its lower connection to S1 or S2 remains unresolved.',
 'Both internal stairs return to N3. Preserve the bay-facing recess and open upper edge while testing a second exit.',
 'Test the ground-to-mezzanine connection against service intrusions. Keep the shared edge open for collaboration.'][i],
 'Check structure and facade supports before altering openings. No extra floor or load path is assumed.'
 ],11,19)
 impact=read('Study-impact')[key]
 txt(36,105,['Dashed gold marks the study window. Gold cells mark the selected field. The plan and section have separate scale bars.'],10,16,M)
 txt(756,140,['Field overlap    /    A %.1f ft²     B %.1f ft²       ·       Net space displaced in this window    /    A %.1f ft²     B %.1f ft²'%(impact['A']['cells'],impact['B']['cells'],impact['A']['net'],impact['B']['net']),
 'B protects the cells. Verify adjacent rooms and sightlines before reserving the surrounding area.'],11,18,G)
 end()
start('The upper gallery is occupied','RECESSED RETURNS    /    TRANSVERSE SECTIONS','The upper plate already meets glass at selected returns. A dark wall alone is insufficient evidence for an extra floor.')
for i,n in enumerate(names):
 x=36+770*i;key=n+'Glass';q=cuts[key]
 head(x,678,n.upper()+'    /    '+['3,588','4,345'][i]+' FT² UPPER PLATE')
 s=section(key,(x,258,734,382),-35,94,50)
 xx=x+35*s
 g.line([(xx,258+31.65*s),(xx,625)],ice,1,(3,3))
 g.label(xx,628,'Return glass',10,ice,.5,True)
 g.label(x+717,265+31.653*s,'+30.65',10,ice,1,True)
 g.bar(x,239,10)
 txt(x,200,['Section normal to daylight return 1–3 at X %.2f, Z %.2f.'%tuple(q['p']),'Cyan marks tagged glazing. White marks the enclosing cut. Gold marks stair and steel elements.',
 ['48 original and four added upper panes. 100 blocked and 30 unpaired candidates.','53 original and four added upper panes. 109 blocked and 28 unpaired candidates.'][i],
 'Keep solid returns intact. Review lower stair links and the exterior promenade before extending enclosure.'],11,21)
end()
g.c.save()
pdf=PdfWriter()
pdf.append(str(out/'packet.pdf'));pdf.append(str(temp/'Study.pdf'))
pdf.write(out/'Review.pdf')
print(num)
