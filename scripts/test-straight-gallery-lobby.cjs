const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('./ts-test-register.cjs');
const dir='../src/components/polygonExperiment/';
const territories=require(dir+'territories.ts');
const {formStraightGallery}=require(dir+'straightGalleryLobby.ts');
const {resolveGalleryCrossings,spanOutline}=require(dir+'straightGallerySpans.ts');
const {lobbyStudy}=require(dir+'allocatedDesign.ts');
const {lobbyMeshSolid}=require(dir+'lobbyFormation.ts');
const {projectMesh,siteMesh}=require(dir+'continuousFormation.ts');
const {LOBBY_FIXED_SPACING}=require('../src/components/lobbySpacingRules.ts');

async function main(){
  const api=await require('manifold-3d/manifold.js').default();api.setup();
  global.fetch=async url=>new Response(fs.readFileSync(path.join(__dirname,'../public',new URL(url,'http://localhost').pathname)));
  const run=(index,anchor,tangent,length,width)=>({index,anchor,tangent,inward:[-tangent[1],tangent[0]],fullLength:length,length,width});
  const shorter=run(1,[14,7],[0,1],11,2),longer=run(0,[7,0],[1,0],20,2);
  for(const inputs of [[longer,shorter],[shorter,longer]]){
    const [a,b]=resolveGalleryCrossings(inputs);
    assert.equal(b.length,11);
    assert.equal(a.stoppedBy,1);
    assert(a.length<6 && a.length>5.9,'the longer bay ends just before the near face of the shorter one');
  }
  const opposing=resolveGalleryCrossings([run(0,[0,0],[1,0],24,4),run(1,[1,20],[-1,0],8,2)]);
  assert.equal(opposing[1].length,8);
  assert(opposing[0].length>11.9 && opposing[0].length<12);
  // Rounded plan of the Southern seed-2041 gallery allocation. Its pointed
  // return and curved frontage expose both radial deformation and incorrect
  // silhouette measurements where terraces meet the common floor.
  const tip=new api.CrossSection([[[114,-32],[93,-12],[58,-41],[69,25],[24,-8],[3,-15],[9,-24],
    [16,-27],[18,-36],[27,-58],[33,-66],[40,-65],[46,-70],[59,-78],[73,-85],
    [87,-91],[105,-94],[122,-98],[130,-101]]]);
  const type='linear-gallery-lobby';
  const gallery=await formStraightGallery(api,tip,[0,0],0,20,[],8,false);
  const ref=await lobbyStudy(type,20,8);
  const extent=values=>Math.max(...values)-Math.min(...values);
  assert.deepEqual(gallery.letters.map(l=>l.letter),ref.letters.map(l=>l.letter));
  const leftFront=[[3,-15],[9,-24],[16,-27],[18,-36],[27,-58],[33,-66]],rightFront=[[130,-101],[114,-32],[93,-12]];
  const onFront=(p,line)=>line.slice(1).some((b,i)=>{
    const a=line[i],dx=b[0]-a[0],dy=b[1]-a[1],f=((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy);
    return f>=0&&f<=1&&Math.hypot(p[0]-a[0]-dx*f,p[1]-a[1]-dy*f)<.01;
  });
  assert.equal(gallery.placements.filter(p=>onFront(p.anchor,leftFront)).length,2);
  assert.equal(gallery.placements.filter(p=>onFront(p.anchor,rightFront)).length,2);
  let fanWidthChange=0;
  for(const [i,bay] of gallery.placements.entries()){
    const n=bay.spanDirection,t=[n[1],-n[0]];
    for(let j=i*2;j<i*2+2;j++){
      const points=gallery.letters[j].mesh.positions,src=ref.letters[j].mesh.positions;
      const width=[],depth=[],height=[];
      for(let k=0;k<points.length;k+=3){
        width.push(points[k]*t[0]+points[k+2]*t[1]);depth.push(points[k]*n[0]+points[k+2]*n[1]);height.push(points[k+1]);
      }
      if(j===i*2)assert(Math.abs(Math.min(...depth)-bay.anchor[0]*n[0]-bay.anchor[1]*n[1])<.002,'L foot must reach its frontage');
      const sourceDepth=extent(ref.letters[i*2].mesh.positions.filter((_,k)=>k%3===2));
      for(const [values,k,scale] of [[width,0,1],[depth,2,bay.spanFeet/sourceDepth],[height,1,1]]){
        assert(Math.abs(extent(values)-extent(src.filter((_,j)=>j%3===k))*scale)<.01,'source letter changed across its local axis '+k);
      }
    }
    if(i%2===0)continue;
    const prior=gallery.placements[i-1],dx=bay.anchor[0]-prior.anchor[0],dy=bay.anchor[1]-prior.anchor[1];
    fanWidthChange=Math.max(fanWidthChange,Math.abs((n[0]-prior.spanDirection[0])*dx+(n[1]-prior.spanDirection[1])*dy)*
      Math.min(prior.spanFeet,bay.spanFeet)/Math.hypot(dx,dy));
  }
  assert(fanWidthChange>2,'the bays must fan across an angled frontage');
  // Compare horizontal cuts of the finished perimeter to the same cuts of
  // the archived Proto-Form architecture placed in each straight bay.
  const native=lobbyMeshSolid(api,ref.architecture),nativeBox=native.boundingBox();
  // Include the walls recessed behind the overhanging plates as well as
  // their openings at the lot line.
  const innerTip=tip.offset(-gallery.placements[0].widthFeet,'Miter'),rim=tip.subtract(innerTip);
  for(const level of [4,8,12]){
    const sourceSection=native.slice(nativeBox.min[2]+level),expectedParts=[];
    let left=nativeBox.min[0];
    for(const [i,p] of gallery.placements.entries()){
      const frontLetter=ref.letters[i*2].mesh.positions;
      const ys=frontLetter.filter((_,k)=>k%3===2),front=Math.min(...ys),stretch=p.spanFeet/extent(ys);
      const mid=left+p.widthFeet/2,n=p.spanDirection,t=[n[1],-n[0]],a=p.anchor;
      const placed=sourceSection.transform([t[0],t[1],0,n[0]*stretch,n[1]*stretch,0,
        a[0]-mid*t[0]-front*n[0]*stretch,a[1]-mid*t[1]-front*n[1]*stretch,1]);
      const strip=new api.CrossSection([spanOutline({anchor:a,inward:n,tangent:t,width:p.widthFeet,length:p.spanFeet})]);
      expectedParts.push(placed.intersect(strip));
      placed.delete();strip.delete();left+=p.widthFeet;
    }
    const joined=api.CrossSection.union(expectedParts),expected=joined.intersect(rim);
    const slice=gallery.solid.slice(level),actual=slice.intersect(rim);
    const missing=expected.subtract(actual),blocked=actual.subtract(expected);
    assert(expected.area()>1 && rim.area()-expected.area()>1,'source has both wall and opening at '+level+' ft');
    assert(missing.area()<.01,'source wall missing at '+level+' ft');
    assert(blocked.area()<.01,'additional wall masks the source opening at '+level+' ft');
    for(const shape of [...expectedParts,sourceSection,joined,expected,slice,actual,missing,blocked])shape.delete();
  }
  rim.delete();innerTip.delete();native.delete();
  const cover=gallery.parts.find(p=>p.id.endsWith('/gallery-roof'));
  const roofPlan=projectMesh(api,cover.mesh,[0,0]),roofOpenings=tip.subtract(roofPlan);
  const upper=gallery.solid.trimByPlane([0,0,1],15.49),upperPlan=projectMesh(api,siteMesh(upper,[0,0],0),[0,0]);
  const openSky=tip.subtract(upperPlan),unintended=openSky.subtract(roofOpenings),blocked=roofOpenings.subtract(openSky);
  assert(roofOpenings.area()>0 && roofPlan.area()>tip.area()/2);
  assert.equal(roofPlan.toPolygons().filter(r=>territories.signedArea(r)<-.1).length,6,
    'the uninterrupted roof perimeter encloses four letter apertures and two fan openings');
  assert(Math.abs(roofOpenings.area()-gallery.lobbySiteFit.roofOpeningAreaFeet2)<.01);
  assert(unintended.area()<.01 && blocked.area()<.02,'formed roof must close the apron and retain the designed skylights');
  for(const shape of [blocked,unintended,openSky,upperPlan,upper,roofOpenings,roofPlan])shape.delete();
  const galleryPlan=projectMesh(api,siteMesh(gallery.solid,[0,0],0),[0,0]);
  const sky=tip.subtract(galleryPlan);
  assert(Math.abs(sky.area()-gallery.missing)<.01,'gallery open area disagrees with the exported triangles');
  // Keep the small survey bevels at the shoulder. Simplifying those edges
  // removes the upper pocket that was visible in the seed-2041 review.
  const southernRing=[
    [114.039,-31.61],[92.967,-12.344],[58.048,-40.641],[68.885,25.585],[24.038,-8.261],
    [3.425,-14.804],[5.289,-18.101],[8.291,-23.201],[8.596,-23.703],[9.599,-24.128],
    [16.391,-26.908],[16.541,-27.523],[18.757,-35.646],[21.358,-43.382],[24.383,-50.695],
    [27.858,-57.558],[31.796,-63.957],[32.999,-65.689],[40.121,-65.189],[40.537,-65.554],
    [46.292,-70.136],[51.986,-73.941],[52.504,-74.262],[59.119,-77.984],[64.889,-80.759],
    [66.06,-81.381],[72.997,-84.781],[80.209,-87.908],[87.619,-90.835],[95.692,-93.1],
    [105.104,-94.026],[113.824,-95.643],[115.395,-96.028],[121.931,-97.874],[129.374,-100.768],
    [130.475,-101.339]
  ];
  const southern=new api.CrossSection([southernRing]);
  const dense=await formStraightGallery(api,southern,[0,0],0,20,[],undefined,false);
  const returns=dense.placements.filter(p=>p.frontage>=2);
  const lowerRow=returns.filter(p=>onFront(p.anchor,southernRing.slice(3,6)));
  assert(lowerRow.length>=7,'the lower tapered frontage must carry a row of complete L/U pairs');
  assert(returns.some(p=>onFront(p.anchor,southernRing.slice(17,21))),'the upper shoulder needs its own pair');
  assert(lowerRow.some(p=>p.baseLiftFeet>0),'the lower return must clear its neighbor in elevation');
  const pitch=dense.lobbySiteFit.pairPitchFeet;
  for(let i=1;i<lowerRow.length;i++)assert(Math.abs(lowerRow[i].stationFeet-lowerRow[i-1].stationFeet-pitch)<.002);
  assert(dense.placements.length>gallery.placements.length*2);
  assert.equal(dense.letters.length,2*dense.placements.length);
  assert(dense.placements.some(s=>s.baseLiftFeet>0),'a same-side crossing should use the available height');
  const bodies=dense.letters.map(l=>lobbyMeshSolid(api,l.mesh));
  let adjoining=0,last;
  for(const [i,p] of dense.placements.entries()){
    const project=l=>{
      const at=[];
      for(let k=0;k<l.mesh.positions.length;k+=3)at.push(p.stationFeet+
        (l.mesh.positions[k]-p.anchor[0])*p.spanDirection[1]-(l.mesh.positions[k+2]-p.anchor[1])*p.spanDirection[0]);
      return [Math.min(...at),Math.max(...at)];
    };
    const l=project(dense.letters[i*2]),u=project(dense.letters[i*2+1]);
    assert(Math.abs(l[1]-u[0]-LOBBY_FIXED_SPACING.linearOverlapFt)<.002,'source L/U overlap');
    if(last&&last.front===p.frontage&&Math.abs(p.stationFeet-last.station-dense.lobbySiteFit.pairPitchFeet)<.002){
      assert(Math.abs(l[0]-last.uMax-LOBBY_FIXED_SPACING.linearClearanceFt)<.002,'U-to-next-L clearance on developed frontage');
      adjoining++;
    }
    last={front:p.frontage,station:p.stationFeet,uMax:u[1]};
    for(let j=0;j<2*i;j++)for(const glyph of bodies.slice(2*i,2*i+2)){
      const overlap=glyph.intersect(bodies[j]);
      assert(overlap.volume()<.0001,'distinct bays must clear in 3D');overlap.delete();
    }
  }
  assert(adjoining>=6 && dense.height<=20.001 && dense.outside<.01);
  assert(dense.lobbySiteFit.roofOpeningAreaFeet2>0 && dense.lobbySiteFit.profileSetbackFeet2<.01);
  const innerSouthern=southern.offset(-.5,'Miter'),denseRim=southern.subtract(innerSouthern);
  const shells=dense.parts.filter(p=>p.id.endsWith('/rule-envelope')).map(p=>lobbyMeshSolid(api,p.mesh));
  const sourceWalls=api.Manifold.union(shells);
  for(const level of [8,12]){
    const sourceCut=sourceWalls.slice(level),builtCut=dense.solid.slice(level);
    const expected=sourceCut.intersect(denseRim),built=builtCut.intersect(denseRim);
    const blocked=built.subtract(expected),lost=expected.subtract(built);
    assert(expected.area()>.1 && blocked.area()<.01 && lost.area()<.01,'Southern auto perimeter at '+level+' ft');
    for(const shape of [sourceCut,builtCut,expected,built,blocked,lost])shape.delete();
  }
  for(const shape of [innerSouthern,denseRim,...shells,sourceWalls])shape.delete();
  bodies.forEach(b=>b.delete());dense.solid.delete();southern.delete();
  for(const shape of [sky,galleryPlan,gallery.solid,tip])shape.delete();
  const islands=new api.CrossSection([[[0,0],[140,0],[140,80],[0,80]],[[200,0],[245,0],[245,35],[200,35]]]);
  const spread=await formStraightGallery(api,islands,[13,-22],3,20,[],17,true);
  assert.equal(spread.letters.length,17,'an aligned opposing span must not drop a letter');
  assert(spread.placements.some(p=>p.stoppedBy!==undefined));
  const left=islands.intersect(api.CrossSection.square([70,90])),right=islands.subtract(left);
  const stepped=await formStraightGallery(api,islands,[0,0],0,20,[{cap:12,section:left},{cap:20,section:right}],8,false);
  const steppedCover=stepped.parts.find(p=>p.id.endsWith('/gallery-roof')).mesh;
  const elevations=[];
  for(let i=0;i<steppedCover.positions.length;i+=3)if(steppedCover.positions[i]<69.99)elevations.push(steppedCover.positions[i+1]);
  assert(Math.abs(Math.max(...elevations)-12)<.001,'cover must descend to meet a lower cap');
  for(const shape of [left,right,stepped.solid,spread.solid,islands])shape.delete();

  // Exercise the Generate Design entry point with automatic quantity. A
  // saved extension setting for other lobbies must not cap the gallery voids.
  const model=require(dir+'model.ts'),registry=require(dir+'polygonRegistry.ts').default;
  const {generateContinuousSite}=require(dir+'continuousDesign.ts');
  territories.geometryKernel=async()=>api;
  const project=structuredClone(require('../public/experiment-inputs/two-zone.json'));
  project.exclusions=[];project.corridors=[];
  project.zones[0].polygon=southernRing;project.zones[1].enabled=false;
  const state=model.initialState();state.site=await model.importSite(JSON.stringify(project),'file');
  const zone=state.site.zones[0],assignment=state.assignments[zone.id]=model.newAssignment();
  assignment.shares['linear-edge-gallery']=0;assignment.shares[type]=100;
  const key=JSON.stringify([state.site.fingerprint,zone.id]);
  state.generation={method:'typology-area',zones:{[key]:{extendLobbyTerritories:false}}};
  const [{architecture}]=(await generateContinuousSite(state,registry,()=>null,()=>{})).records;
  const [member]=architecture.provenance.members;
  assert.equal(member.typology,type);
  assert.equal(member.lobbySiteFit.placement,'straight-gallery-spans/v1');
  assert(member.lobbySiteFit.roofOpeningAreaFeet2>0);
  assert(architecture.components.some(p=>p.id===type+'/gallery-roof'));
  assert.equal(architecture.components.filter(p=>p.id.endsWith('/rule-envelope')).length,member.sourceCount/2);
  console.log('Straight Linear Gallery Lobby geometry and Generate Design checks passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
