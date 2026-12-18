"""Reset lettering from the approved artwork. Coordinates are measured in a 1610 wide proof."""
from press import text,img,line,box,W,gold,blue,white,gray
def rebuild(pg,im,n):
 s=W/1610
 ui='segoeui';b='segoeuib';g='georgia'
 pale=(.79,.84,.85);cyan=(.45,.84,.94);rule=(.19,.29,.31)
 def t(x,y,msg,f=13,c=white,font=ui,end=None):
  text(pg,x*s,y*s,msg,f*s,c,font,end*s if end else None)
 def lines(x,y,ss,f=13,dy=18,end=None,c=white,font=ui):
  for j,st in enumerate(ss.split('|')):t(x,y+j*dy,st,f,c,font,end)
 def l(x,y,end,col=rule,sw=.65):line(pg,x*s,y*s,end*s,y*s,col,sw*s)
 def pic(x,y,u,v):
  k=im.width/1610
  img(pg,im.crop(tuple(round(q*k) for q in (x,y,u,v))),tuple(q*s for q in (x,y,u,v)))
 if n==38:
  pic(432,120,1158,316);pic(951,77,1158,120);pic(502,319,1106,395)
  t(28,29,'THE INTERFACE / MIAMI INNOVATION EXCHANGE',13,white,b);l(28,44,1582,gold,1)
  t(25,129,'Próspera',92,white,g,402)
  lines(30,218,'Honduras Próspera Inc. provides business services|in the Próspera special economic zone on Roatán,|an island off the coast of Honduras. It runs the|zone’s online portal and coordinates permits.',16,21.3,407)
  l(30,335,50,gold,2.4);t(59,339,'MISSION',12.5,white,b)
  lines(30,369,'Próspera aims to give more Hondurans the chance|to start a business or find skilled work locally.',16,21.3,412)
  lines(435,74,'“We honor those who build. Productivity is our purpose.| To create is to live fully.”',19,23,928,white,'georgiai')
  l(443,114,464,gold,2);t(473,117,'PRÓSPERA / THE PRÓSPERIAN ETHOS',10.3,gold,b)
  for x,msg,c in [(514,'SOUTHERN BUILDING',cyan),(753,'EXCHANGE COURT',gold),(974,'NORTHERN BUILDING',white)]:t(x,406,msg,11,c,b)
  t(1190,87,'COMPANY GOALS',23,white,b)
  for j,(h,d) in enumerate([('Support entrepreneurs','Help founders register a company online and|get the permits they need to open.'),('Attract investment','Bring Honduran and international investors|into local businesses and development projects.'),('Create local jobs','Encourage companies that expand in Honduras|to hire local workers for well-paid positions.')]):
   y=136+j*100
   pg.draw_circle((1208*s,(y-7.5)*s),15.5*s,color=gold,width=s)
   t(1200,y-3,'0'+str(j+1),13,white,b);t(1238,y,h,24,white,g,1575);lines(1192,y+27,d,16,21,1578)
   if j<2:l(1191,y+65,1582)
  l(28,418,1582,gold,1);l(28,445,49,cyan,2);t(57,450,'THE MIAMI PROPOSAL',12,white,b)
  t(223,450,'The Interface pairs workshops and studios with labs and offices across a public plaza. A waterfront gallery gives founders a place to show their work.',15)
 if n==24:
  pic(25,97,328,397);pic(380,137,884,257)
  t(26,45,'From Lobby SOM To Hybrid Rules',36,white,g,630)
  lines(678,26,'Each cell on the self-organizing map (SOM) blends five lobby types.|The three highlighted cells correspond to the models and measurements shown here.',15.5,21)
  for y in (62,428):l(28,y,1582,gold,1.2)
  for j,(x,h) in enumerate([(28,'LOBBY SOM / TOP VIEW'),(359,'SELECTED HYBRIDS'),(943,'LOBBY RULES / MEASURED GEOMETRY')]):
   t(x,88,'0'+str(j+1),14,gold,b);t(x+30,88,h,14,white,b)
  lines(359,112,'Each percentage shows how much one lobby type contributes to a hybrid.|The five shares in each column total about 100% after rounding.',14,19,914)
  lines(943,112,'The source column links each measurement to the lobby types that use it.|Continuous Hall (L3) and Linear Gallery (L5) both use walkable route length.',14,19,1582)
  t(28,413,'225 cells / (0, 0) at the upper left',13.5,pale)
  for j,(x,loc) in enumerate([(416,'(7, 4)'),(603,'(6, 10)'),(790,'(14, 9)')]):
   t(x,271,'H'+str(j+1),15,gold,b);t(x+28,271,loc,14)
  t(359,295,'SOM INPUT SHARE',12,white,b)
  for j in range(3):t(629+111*j,295,'H'+str(j+1),12,white,b)
  for j,row in enumerate([('Vertical Void','8.8','30.2','16.3'),('Compressed Sequential','6.5','20.0','11.5'),('Continuous Hall','67.6','17.1','19.5'),('Topographic / Ground-Field','9.6','15.8','12.8'),('Linear Gallery','7.4','16.9','39.9')]):
   y=320+j*22.6;l(359,y-17,904,gold if j==0 else rule)
   t(359,y,'L'+str(j+1),12,pale,b);t(387,y,row[0],14)
   for k,v in enumerate(row[1:]):
    top=j==[2,0,4][k];t(619+111*k,y,v+'%',14,gold if top else white,b if top else ui)
  for x,h in zip([1195,1328,1430,1532],['SOURCE','H1','H2','H3']):t(x,159,h,13,white,b)
  for j,row in enumerate([('Walkable route (ft)','L3 + L5','19.61','20.19','20.66'),('Vertical extent (ft)','L1 + L4','16.56','16.54','16.50'),('Interior opening (ft²)','L1','42','—','77'),('Occupied levels','L1','2','—','3'),('Inclined surface rise (ft)','L4','1.22','1.26','1.20'),('Floor-width transitions','L2','6','5','1'),('Connected circulation','L3','63.2%','100%','46.7%')]):
   y=194+j*36;l(943,y-26,1582,gold if j==0 else rule);t(943,y,row[0],15.5);t(1196 if j<2 else 1213,y,row[1],14,pale)
   for k,v in enumerate(row[2:]):t(1337+102*k-3.97*len(v),y,v,15.5,white,b)
  t(28,454,'INPUT SHARES',12,gold,b);t(133,454,'Gold marks the largest share in each column. Continuous Hall contributes 67.6% of H1’s mix.',13)
  t(765,454,'OTHER FORMS',12,gold,b);t(872,454,'You can adapt these rules to any family of forms by choosing which features to measure.',13)
 if n==42:
  for y in [35,415]:l(28,y,1582,gold,1)
  t(27,82,'Próspera by day and night',42,white,g)
  lines(28,108,'At Próspera’s proposed Miami campus, tenants rent private suites and share meeting rooms.|The same bayfront studio hosts focused work, team meetings and public evening reviews.',14.5,19)
  t(835,62,'CLIENT C / WATERFRONT WORK-LEISURE WORKPLACE',11.5,gold,b)
  for x,num,cap in [(835,'400–500','WORKDAY'),(1019,'≈ 800','EVENING AT THE BAY'),(1207,'≈ 1,500','BADGE HOLDERS + VISITORS'),(1429,'8 AM–10 PM','DAILY HOURS')]:
   t(x,101,num,23,white,g);t(x,125,cap,10,pale,b)
  for x,title in [(28,'WORKSPACE'),(241,'LOW OCCUPANCY / DAY'),(511,'HIGH OCCUPANCY / EVENING'),(835,'DAY / WATERFRONT STUDIO'),(1218,'EVENING / PUBLIC PROMENADE')]:t(x,154,title,11.5,gold if x>1200 else cyan,b)
  for j,(name,people,day,eve) in enumerate([('Biotech & health','Researchers and clinicians','Labs need controlled airflow|and a separate service route.','Clinicians demonstrate devices at the|sample desk. Labs stay staff-only.'),('Finance & fintech','Analysts and advisers','Private offices keep calls quiet|and client records out of sight.','Advisers meet guests in booked rooms.|Only staff can enter the offices.'),('Software','Developers and founders','Quiet desks with reliable power|and data support focused work.','Founders show software on shaded|screens by the Exchange Court.'),('Manufacturing','Fabricators and robotics teams','Wide bays allow robot testing.|Isolated floors limit vibration.','Technicians bring prototypes to the|south gallery for hands-on trials.'),('Design studio','Architects and contractors','Shaded desks reduce glare. Teams|compare samples with clients.','Designers move chairs aside for a|public review at the bay windows.')]):
   y=185+j*48.6;l(28,y-20,794,cyan if not j else rule)
   t(28,y,name,16.5,white,g);t(28,y+17,people,11.5,pale);lines(241,y,day,13.5,17.5);lines(511,y,eve,13.5,17.5,795)
  pic(834,164,1199,370);pic(1217,164,1582,370)
  lines(835,386,'Designers work at individual desks or gather|around a shared table to review a model.',13.5,17)
  lines(1218,386,'Visitors walk the bayfront, sit by the water or|stop to discuss a model with its designers.',13.5,17)
  t(28,446,'AT CLOSING',11.5,gold,b);t(126,446,'Teams store samples, clear the tables and reset the studio for the next morning.',13.5)
 if n in (27,28,29):
  # Keep each source scale and gold marker intact. Rebuild the labels and dividers only.
  from pymupdf import Font
  family=[['VERTICAL VOID LOBBY','COMPRESSED SEQUENTIAL LOBBY','CONTINUOUS HALL LOBBY','TOPOGRAPHIC / GROUND-FIELD LOBBY','LINEAR GALLERY LOBBY'],['OPEN HALL WORKSPACE','CASCADED / TERRACED PLATES','FLAT DEEP-PLAN PLATE','VOID-EDGE WORKSPACE','FOLDED / UNDULATING WORK SURFACE'],['STEPPED AMPHITHEATER','VOID-FIELD GATHERING','INSERTED HORIZONTAL PLATE','CONTAINED ROOM-WITHIN-VOLUME','LINEAR EDGE GALLERY']][n-27]
  pic(0,0,1610,41);pic(0,455,1610,469)
  k=1610/3200; col=(.63,.63,.63)
  for y in [88,137,902]:l(108*k,y*k,3091*k,col,.6)
  for x in [108,704,1301,1898,2495,3091]:line(pg,x*k*s,88*k*s,x*k*s,902*k*s,col,.55)
  for i,name in enumerate(family):
   x=108+i*596.6
   for mid,y,msg,size in [(298,121,name,9.4),(298,160,'ISOMETRIC VIEW',6.8),(149,631,'SECTION VIEW',6.8),(447,631,'RANKINGS',6.8)]:
    t((x+mid)*k-Font('helv').text_length(msg,fontsize=size)/2,y*k,msg,size,white,'arial')
   pic((x+4)*k,169*k,(x+592)*k,603*k)
   pic((x+4)*k,640*k,(x+292)*k,889*k)
   for j,desc in enumerate(['OPEN VOLUME','VISUALLY CONNECTED','CIRCULATION ACTIVATED','VERTICALLY INTEGRATED','CENTRALIZED']):
    y=650+52.4*j
    t((x+314)*k,y*k,desc,6.2,pale,'arial')
    pic((x+315)*k,(y+2)*k,(x+586)*k,(y+25)*k)
    t((x+326)*k,(y+39)*k,'1',5.9,white);t((x+563)*k,(y+39)*k,'5',5.9,white)
 if n==39:
  t(23,14,'THE INTERFACE     /     MIAMI INNOVATION EXCHANGE',8,white,b)
  t(22,40,'Two clusters, one public plaza',28,white,g)
  lines(23,54,'The two clusters frame a public plaza and step down from the road toward the water, placing their public entrances along the promenade.|The making cluster angles outward to display prototypes from the workshops and studios, while the quieter cluster folds inward around reception to separate visitors from the labs and private offices.',9.25,12)
  l(23,74,1586,gold,1)
  for x,title,c in [(23,'SITE PLAN',cyan),(249,'ACTIVE END',gold),(692,'QUIET END',cyan),(1137,'SITE AREA RECONCILIATION',gold)]:
   l(x,88,x+11,c,2);t(x+16,93,title,8.6,white,b)
  pic(22,100,217,452);pic(318,119,485,220);pic(771,119,932,220);pic(1134,356,1345,442)
  for i,x in enumerate([249,692]):
   t(x,116,['Making & Design','Research & Business'][i],18,white,g)
   z=x+[278,292][i]
   l(z,166,z+14,gold,1);t(z,181,['North passage','South passage'][i],8,white,b)
   lines(z,193,['Fabrication on one side,|design and software|studios on the other.','Controlled labs and|finance suites flank|the exterior walk.'][i],7,9)
   l(x,226,x+414,gold);t(x,238,'SPACE & PLANNING BASIS',7.2,white,b);t(x+369,238,'GROSS SQ FT',7.2,white,b)
   rows=[[('01','Manufacturing & robotics','20,880','Three prototype bays share tooling and stock. Two enclosed cells isolate robot tests.|3 × 3,600 prototype   +   2 × 2,100 test   +   2,400 tooling'),('02','Architecture, construction & real estate','10,512','Four studio teams share materials, pin-up space and a model shop beside fabrication.|4 × 1,440 studio   +   1,920 materials / pin-up   +   1,080 model shop'),('03','Technology & software','8,640','Five team rooms share quiet call rooms and an integration space for prototype reviews.|5 × 960 team   +   1,200 focus / video   +   1,200 integration'),('A','Public demonstration gallery','6,240','Two display bays and a forum support simultaneous exhibits and demonstrations.|2 × 1,650 display   +   1,400 forum   +   500 prep / storage')],[('04','Biotechnology & healthcare','20,400','Six controlled lab suites share instruments and clean preparation space.|6 × 2,100 lab   +   2,600 instruments   +   1,800 clean prep'),('05','Finance & fintech','16,560','Six secure suites share four private meeting rooms and a controlled support room.|6 × 1,800 suite   +   4 × 420 meeting   +   1,320 secure support'),('B','Public waterfront reception','4,200','Check-in screens access to tenants. A public lounge and two exhibit rooms face the water.|750 check-in   +   1,500 lounge   +   2 × 625 exhibit'),('','Public and private access','','Visitors enter at waterfront reception. The exterior corridor opens onto the plaza|and passes the controlled lab and office entrances.')]][i]
   for j,(num,title,value,info) in enumerate(rows):
    y=254+j*42.5
    if num:
     pg.draw_circle(((x+6)*s,(y-3)*s),6*s,color=cyan if num in ('02','03','04','05') else white,width=.68)
     t(x+2.8,y-1,num,5.3,white,b)
    t(x+(16 if num else 0),y,title,10.5,white,b)
    if value:t(x+378,y,value,11.6,white,b,x+414)
    lines(x,y+12,info,8.2,11,x+406)
    l(x,y+29,x+414,gold if j==3 else rule,.44)
   for j,(u,key) in enumerate([(0,'NET PROGRAM'),(149,'SHARED ALLOWANCE'),(327,'CLUSTER GROUND FLOOR')]):
    t(x+u,430,key,7,white,b);t(x+u,448,[['38,560','+ 7,712','46,272 sq ft'],['34,300','+ 6,860','41,160 sq ft']][i][j],14.5,white,b if j==2 else ui,x+414)
  t(1137,126,'87,432',28,white,g);t(1243,126,'sq ft of enclosed ground floor',13.5)
  t(1137,144,'Making & Design    +    Research & Business',9);t(1502,144,'46,272    +    41,160',9.7,white,b,1585)
  l(1137,157,1586,gold)
  for j,(key,v) in enumerate([('Parcel area','246,390 sq ft'),('Land outside both buildings','158,958 sq ft'),('One central public plaza','62,695 sq ft'),('Building coverage','35.49%')]):
   t(1137,174+16*j,key,9.6);t(1526,174+16*j,v,9.6,white,b,1586)
  t(1137,242,'The plaza is included in the land outside the buildings.',8)
  l(1137,257,1586)
  t(1137,278,'How the spaces were sized',15,white,g)
  lines(1137,294,'The room counts and net areas are proposed design assumptions. Each space receives 20% of its net|area for internal circulation, walls, toilets and building services. The cluster totals are the sum of those|gross areas.',9.75,13,1580)
  t(1137,351,'ROAD-TO-WATER SECTION',7,white,b)
  t(1373,371,'A walk through both clusters',9.6,white,b)
  lines(1373,385,'The passages follow the joint between the 60- and|40-foot wings. A 16-foot-high opening shelters|the walk through each cluster. Both passages|open directly onto the public plaza.',7.6,10.5)
  t(1373,437,'12 ft minimum clear width',7,white,b)
