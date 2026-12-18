from draw import *
import zipfile,io,re,shutil
folder=Path(sys.argv[1])/'packet';links=folder/'Links';links.mkdir(parents=True,exist_ok=True)
prefix='A4-Stepped-Amphitheater-Site-Rule-Set'
g=Page(links/(prefix+'-saved-banks.pdf'),384,172)
g.box(0,0,384,172);g.plan(192,89,1192,-2148,150);g.saved()
for x,t in [(80,'NORTHERN'),(297,'SOUTHERN')]:g.label(x,161,t,8,W,.5)
g.call(land['attachment']['Northern']['points'][2],158,55,'58.3 ft',G,8)
g.call(land['attachment']['Southern']['points'][2],208,129,'41.4 ft',G,8)
g.label(191,89,'OPEN COURT',7.5,M,.5)
g.bar(1,12,100)
for i,y in enumerate(land['source']['Northern']['worldTopsFeet']):
 x=99+i*31.6;g.box(x,12,31.6,6,B[i]);g.label(x+15.8,1,'+%.2f'%y,7.1,W,.5)
g.finish()
g=Page(links/(prefix+'-extension-plan.pdf'),556,470)
g.box(0,0,556,470);g.plan(278,253,1195,-2158,50);g.clip(0,35,556,435);g.saved();g.court()
for x,t in [(55,'NORTHERN CLUSTER'),(228,'STREET'),(490,'SOUTHERN CLUSTER')]:g.label(x,452,t,7.5,M,.5,True)
for ring in L['outline']:
 for u,v0 in zip(ring,ring[1:]):
  if u[0]>np.interp(u[1],[x[1] for x in sorted(L['centreline'],key=lambda v:v[1])],[x[0] for x in sorted(L['centreline'],key=lambda v:v[1])])+6 and abs(u[1]+2126)>14:g.trace([u,v0],G,.65,(2,2))
for p,x,y,t in [([1143,-2127],166,330,'1   CROSSING'),([1133.27,-2191.56],363,269,'2   INNER COURT EDGE'),([1190,-2039],124,136,'3   TERRACES'),([1090,-2291],487,314,'3   TERRACES')]:g.call(p,x,y,t,G,8)
for p,x,y,t in [([1066,-2241],343,437,'T2   +5.14'),([1119,-2156],355,341,'T1   +3.22'),([1200,-2026],48,160,'T4   +9.94'),([1102,-2313],511,297,'T4   +9.94'),([1175,-2070],67,252,'T2   +5.14'),([1160,-2090],166,215,'T1   +3.22'),([1220,-2145],314,210,'Service bay')]:g.call(p,x,y,t,M,7.5)
for p,t in [([1153,-2126],'+1.30'),([1262,-2126],'26 ft drive'),([1324,-2126],'120 ft hammerhead')]:g.label(*g.pt(p),t,7.1,W,.5,True)
g.end();g.box(.2,35,555.5,434.7,None,M,.4);g.bar(0,21,50)
for i,t in enumerate(['Court   +1.30','Bank   +2.26','T1   +3.22','Bank   +4.18','T2 walk   +5.14']):
 x=117+i*87;g.box(x,20,14,7,B[i]);g.label(x+20,20,t,7.3)
for i,(t,c,dash) in enumerate([('1   Crossing',G,()),('2   Court edge',G,(2,2)),('3   Frontage',G,()),('Walk',W,(4,2)),('Ramp',M,()),('Stairs',ice,()),('Pocket',G,()),('2 ft guide',G,(3,2))]):
 x=[0,72,157,238,296,355,411,484][i]
 if i==6:g.box(x,2,15,6,B[0],G)
 else:g.line([(x,5),(x+15,5)],c,[1,.6,2,1.25,4,4,1,.65][i],dash)
 g.label(x+19,2,t,7.25)
g.finish()
texts={'10d':['L / U / V LETTERS    /    EIGHT TERRACE BANKS    /    1 IN = 150 FT'],'112':['Gold marks letter footprints and available frontage. Elevations in feet.'],'119':['SAVED PARAMETERS'],'11d':['NORTHERN  /  SOUTHERN'],'122':['14  /  8','3.52  /  3.50','0.96  /  0.96','8  /  8','12,250  /  7,208'],'12c':['Drive section, 1 in = 32 ft. The 2 ft guide in plan is provisional. Check turning and grades.'],'12e':['Available frontage is 58.3 ft north and 41.4 ft south. The strip touches 91.2 ft in total.'],'133':['THREE EDGE CONDITIONS    /    TERRACE PLAN    /    1 IN = 50 FT'],'13b':['Section, 1 in = 12 ft. As at Namba Parks, the curving path widens into planted rooms where people can pause.'],'140':['EXCHANGE COURT    /    OUTDOOR GATHERING'],'14c':['MODEL MEASUREMENTS'],'14f':['Combined contact with the two banks','Paving transferred to the crossing','Walk between the two T4 crowns','Largest sampled riser'],'151':['91.2 ft','7.96 ft²','369.3 ft','0.48 ft']}
with zipfile.ZipFile(a/'packet.zip') as z:
 for f in z.namelist():
  if f.startswith('Links/'):
   dst=folder/f
   if (out/dst.name).exists():shutil.copyfile(out/dst.name,dst)
   elif not f.endswith(('extension-plan.pdf','saved-banks.pdf')):dst.write_bytes(z.read(f))
  if f=='Specifications.json':(folder/f).write_bytes(z.read(f))
  if f.endswith('.idml'):
   with zipfile.ZipFile(io.BytesIO(z.read(f))) as src,zipfile.ZipFile(folder/'Terrace.idml','w') as doc:
    for item in src.infolist():
     b=src.read(item)
     key=item.filename.split('_st')[-1].split('.')[0]
     if key in texts:
      it=iter(texts[key]);b=re.sub('<Content>.*?</Content>',lambda a:'<Content>'+next(it)+'</Content>',b.decode()).encode()
     doc.writestr(item,b)
