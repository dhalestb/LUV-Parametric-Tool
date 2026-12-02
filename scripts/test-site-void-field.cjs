const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('./ts-test-register.cjs');
const root='../src/components/polygonExperiment/';
const {formTerritory,siteMesh}=require(root+'continuousFormation.ts');
const territory=require(root+'territories.ts'),{siteHeightBands}=require(root+'compositionHeights.ts');
const registry=require(root+'polygonRegistry.ts').default;
const {perimeterPresets,placeAtSavedMiamiPosition}=require('../src/components/siteDevelopment/perimeterPresets.ts');
const {polygonOpen}=require('../src/components/siteDevelopment/geometry.ts');

// Recreate the two perimeter review studies without needing a browser export.
function usePerimeterMix(study){
 const {site,assignments,territoryByZone}=study;
 assert.equal(site.zones.length,2,'The perimeter review uses the two-zone Miami fixture');
 const scale=site.coordinates.feetPerModel;
 site.modelReference={id:'miami-waterfront',scale};
 for(const [index,zone] of site.zones.entries()){
  const id=index===0?'north':'south';
  zone.polygon=polygonOpen(placeAtSavedMiamiPosition(id,scale));
  zone.areaFeet2=perimeterPresets[id].area;
  zone.inputParameters.maxHeightFeet=60;
  const {shares}=assignments[zone.id];
  Object.keys(shares).forEach(key=>shares[key]=0);
  shares['linear-edge-gallery']=index===0?45:35;
  shares['vertical-walls']=index===0?20:15;
  shares['room-within-volume']=index===0?20:30;
  shares['void-field']=index===0?15:20;
  territoryByZone[zone.id].controls.clustering=index===0?40:65;
 }
}

function exteriorCoverage(rings,wall,height){
 let covered=0,perimeter=0,longestGap=0;
 for(const ring of rings.filter(r=>territory.signedArea(r)>0)){
  let gap=0,leadingGap=0,hitBefore=false;
  for(const [i,a] of ring.entries()){
   const b=ring[(i+1)%ring.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
   if(length<1e-6)continue;
   const steps=Math.ceil(length/2),nx=-dy/length,ny=dx/length;
   for(let j=0;j<steps;j++){
    const t=(j+.5)/steps,x=a[0]+dx*t,y=a[1]+dy*t;
    if(wall.rayCast([x-nx*.5,y-ny*.5,height],[x+nx*10,y+ny*10,height]).length){
     covered+=length/steps;longestGap=Math.max(longestGap,gap);gap=0;hitBefore=true;
    }else{
     gap+=length/steps;
     if(!hitBefore)leadingGap+=length/steps;
    }
    perimeter+=length/steps;
   }
  }
  longestGap=Math.max(longestGap,hitBefore?gap+leadingGap:gap);
 }
 return {covered,perimeter,longestGap};
}
async function main(){
 const api=await require('manifold-3d/manifold.js').default();api.setup();territory.geometryKernel=async()=>api;
 global.fetch=async url=>new Response(fs.readFileSync(path.join(__dirname,'../public',new URL(url,'http://localhost').pathname)));
 const original=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).settings,rows=[];
 const output=process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:undefined;
 const savedMix=process.argv.includes('--saved-mix');
 const perimeterMix=process.argv.includes('--perimeter-mix');
 const currentMix=perimeterMix||process.argv.includes('--current-mix');
 if(perimeterMix)usePerimeterMix(original);
 const shares=process.argv.includes('--mixed-only')?[]:currentMix?[null]:savedMix?[35]:process.argv.includes('--full-only')?[100]:[25,100];
 for(const sampleShare of shares)for(const zone of original.site.zones){
  const input=structuredClone(original),assignment=input.assignments[zone.id];
  const share=sampleShare??assignment.shares['void-field'];
  if(!currentMix){
   Object.keys(assignment.shares).forEach(k=>assignment.shares[k]=0);
   assignment.shares['void-field']=share;assignment.shares['vertical-walls']=100-share;
  }
  if(savedMix){
   const north=zone===original.site.zones[0];
   assignment.shares['linear-edge-gallery']=north?45:35;
   assignment.shares['vertical-walls']=north?20:15;
   assignment.shares['room-within-volume']=north?0:15;
  }
  const controls=territory.compositionControls(input.territoryByZone[zone.id].controls);
  const plan=territory.generateTerritories(api,input.site,zone,assignment,controls,'area',registry);
  const allocated=plan.territories.find(t=>t.typology==='void-field'),origin=allocated.label;
  const local=rings=>rings.map(r=>r.map(([x,y])=>[x-origin[0],y-origin[1]]));
  const owned=[],own=s=>(owned.push(s),s);
  try{
   const ground=own(new api.CrossSection(local(allocated.contours),'NonZero'));
   const permitted=own(new api.CrossSection(local(plan.permitted),'NonZero'));
   const env=siteHeightBands(api,input.site,zone,null,permitted,origin,own);
   const bands=env.bands.filter(b=>own(b.section.intersect(ground)).area()>1e-6);
   const rule=registry.items.find(r=>r.id==='void-field');
   const generate=(seed=plan.seed)=>{
    const result=formTerritory(api,ground,origin,env.base,rule,{letters:[]},[0,0],controls.clustering,env.zoneCap,bands,undefined,seed);
    own(result.solid);
    return result;
   };
   const result=generate(),report=result.voidField;
   if(share===25&&zone===original.site.zones[0]){
    const layout=r=>r.letters.filter(l=>l.id.includes('/perimeter-')).map(l=>l.mesh.positions.slice(0,3));
    assert.deepEqual(layout(result),layout(generate()),'Identical settings replay the same wall placement');
    assert.notDeepEqual(layout(result),layout(generate(plan.seed+1)),'A new seed moves the exterior guide stations');
   }
   const solid=mesh=>{
    const raw=new api.Mesh({numProp:3,vertProperties:Float32Array.from(mesh.positions,(_,i)=>mesh.positions[3*Math.floor(i/3)+[0,2,1][i%3]]-[origin[0],origin[1],env.base][i%3]),triVerts:Uint32Array.from(mesh.indices,(_,i)=>mesh.indices[3*Math.floor(i/3)+[0,2,1][i%3]])});
    raw.merge();const body=own(new api.Manifold(raw));assert.equal(body.status(),'NoError');return body;
   };
   // Validate the same combined mesh shown in the app and the separately
   // exported pieces. Re-unioning rounded, already joined pieces can introduce
   // false faces at coincident joints.
   const exported=solid(siteMesh(result.solid,origin,env.base));
   const pieces=new Map(result.parts.map(part=>[part.id,solid(part.mesh)]));
   let deckChecks=0,wallChecks=0,jointChecks=0;
   for(const a of report.atriums){
    const cut=solid(a.cutter);
    const obstruction=own(exported.intersect(cut)).volume();
    assert.ok(obstruction<1e-5,'Full-height atrium is unobstructed: '+zone.id+' '+share+'% '+a.source+' overlap '+obstruction);
    const bounds=cut.boundingBox();
    for(const [id,piece] of pieces){
     const box=piece.boundingBox();
     if(box.min.some((min,axis)=>min>=bounds.max[axis]||box.max[axis]<=bounds.min[axis]))continue;
     const overlap=own(piece.intersect(cut)).volume();
     assert.ok(overlap<1e-5,'Exported '+id+' leaves the atrium clear');
    }
    for(const floor of report.floors.filter(f=>a.source.startsWith(f.region+'/')&&f.top>1)){
     const z=(floor.top+floor.bottom)/2;
     assert.ok(own(own(exported.slice(z)).intersect(own(cut.slice(z)))).area()<1e-5,'No intermediate floor or roof caps the atrium');deckChecks++;
    }
    const [x,y]=a.skyRay;
    for(const [dx,dy] of [[0,0],[.025,0],[-.025,0],[0,.025],[0,-.025]])
     assert.equal(exported.rayCast([x+dx,y+dy,.8],[x+dx,y+dy,result.height+1]).length,0,'Clear sky ray');
    assert.ok(a.views.every(v=>v.clear));
    for(const v of a.views){
     assert.equal(exported.rayCast(v.from,v.to).length,0,'The exported floor opens toward its atrium');
     assert.ok(own(own(api.Manifold.cube([.05,.05,.05],true)).translate(v.foot)).subtract(exported).volume()<1e-8);
    }
   }
   assert.ok(report.atriums.length>=2);
   assert.ok(report.walls.some(w=>Math.abs(w.tiltDegrees)>5),'Include a visibly inclined wall');
   assert.ok(report.walls.some(w=>w.tiltDegrees>0)&&report.walls.some(w=>w.tiltDegrees<0),'Walls lean in both directions');
   const wallParts=[];
   let secondLevelSegments=0;
   const sourceIds=new Set(result.letters.map(letter=>letter.id));
   for(const wall of report.walls){
    const part=result.parts.find(p=>p.id==='void-field/'+wall.id),body=pieces.get(part.id);
    assert.deepEqual(part.sources,[wall.source]);
    assert.ok(sourceIds.has(wall.source));
    wallParts.push(body);
    const b=body.boundingBox(),low=b.min[2]+.2,high=b.max[2]-.2;
    if(wall.source.includes('-second-')){
     assert.ok(Math.abs(b.min[2]-14.25)<.001&&b.max[2]<=30.001,'New walls are confined to the second storey');
     secondLevelSegments++;
    }
    const a=own(body.slice(low)),z=own(body.slice(high));
    const translated=own(a.translate([(high-low)*wall.normal[0]/wall.normal[2],(high-low)*wall.normal[1]/wall.normal[2]]));
    assert.ok(own(translated.subtract(z)).area()+own(z.subtract(translated)).area()<.005,'Wall follows its transformed source normal');wallChecks++;
    assert.ok(Math.abs(wall.tiltDegrees)<=10);
   }
   for(const joint of report.joints){
    const body=pieces.get('void-field/'+joint.id);
    wallParts.push(body);
    for(const source of joint.sources){
     const wall=pieces.get('void-field/'+report.walls.find(w=>w.source===source).id);
     assert.ok(own(wall.intersect(body)).volume()>.001,'Clean joint touches both source walls');jointChecks++;
    }
   }
   const wallBody=own(api.Manifold.union(wallParts));
   let slabEdgesChecked=0,removedPlateArea=0;
   for(const floor of report.floors.filter(f=>f.bottom>0)){
    const z=(floor.top+floor.bottom)/2;
    const slab=own(pieces.get('void-field/'+floor.id).slice(z));
    const wallAtSlab=own(api.CrossSection.union(wallParts.map(body=>own(body.slice(z)))));
    const permittedAtLevel=bands.length
     ?own(own(api.CrossSection.union(bands.filter(b=>b.cap>=floor.top).map(b=>b.section))).intersect(ground))
     :ground;
    const inset=own(permittedAtLevel.offset(-4,'Round',2,24));
    const exteriorSlab=own(slab.subtract(inset));
    const supportedEdge=own(wallAtSlab.offset(2.05,'Round',2,20));
    assert.ok(own(exteriorSlab.subtract(supportedEdge)).area()<.01,
     'Upper slab edge never fills the exposed territory margin away from the façade: '+floor.id);
    assert.ok(own(slab.intersect(wallAtSlab)).area()>.01,'Upper slab meets its wall bearings');
    const completeRegion=bands.find(b=>b.id===floor.region);
    removedPlateArea+=(completeRegion?own(ground.intersect(completeRegion.section)).area():ground.area())-slab.area();
    slabEdgesChecked++;
   }
   assert.ok(slabEdgesChecked>0&&removedPlateArea>0,'Retain supported slabs with trimmed edges');
   const wallSection=own(wallBody.slice(5));
   const wallGroups=wallSection.decompose().map(own);
   const exterior=exteriorCoverage(ground.toPolygons(),wallBody,5);
   const coverage=exterior.covered/exterior.perimeter;
   const upperCoverage=exteriorCoverage(ground.toPolygons(),wallBody,17).covered/exterior.perimeter;
   console.log('Perimeter fit',share,zone.id,{coverage,upperCoverage,perimeter:exterior.perimeter,walls:report.walls.length,joints:report.joints.length,groups:wallGroups.length});
   assert.ok(coverage>.55,'Most exterior frontage has letter-led walls near the slab edge');
   if(savedMix){
    assert.ok(coverage>.75&&upperCoverage>.75,'Both occupied levels cover at least three quarters of the saved Miami exterior');
    assert.ok(report.joints.length>report.walls.length/2,'Most exterior wall segments join a neighbour');
   }
   if(currentMix){
    for(const elevation of [22,28]){
     const active=own(ground.intersect(own(api.CrossSection.union(bands.filter(b=>b.cap>=elevation).map(b=>b.section)))));
     const fit=exteriorCoverage(own(active.simplify(.35)).toPolygons(),wallBody,elevation);
     assert.ok(fit.longestGap<19,'Second-storey exterior retains only local openings at '+elevation+' ft: '+fit.longestGap);
     assert.ok(fit.covered/fit.perimeter>.8,'Second-storey enclosure covers most of the exposed frontage');
     console.log('Second-storey fit',zone.id,elevation,fit,secondLevelSegments);
    }
    if(zone===original.site.zones[0]){
     assert.ok(secondLevelSegments>0,'Infill the Northern height-step façade');
     assert.ok(report.joints.some(j=>j.id.includes('-second-')),'New segments make clean source-edge joints');
    }
   }
   assert.ok(report.joints.length>0&&wallGroups.length>1,'The façade has joined runs and open breaks');
   for(const band of bands){const high=own(own(exported.intersect(own(band.section.extrude(result.height+1)))).trimByPlane([0,0,1],band.cap+.0001));assert.ok(high.volume()<.001);}
   assert.ok(result.outside<.01&&result.missing<.01);
   const bodies=exported.decompose().map(own).filter(s=>s.volume()>.001);
   assert.ok(bodies.every(s=>s.boundingBox().min[2]<.001),'No floating architectural bodies: '+JSON.stringify(bodies.map(s=>({volume:s.volume(),min:s.boundingBox().min[2]}))));
   const row={share,zone:zone.id,letters:result.letters.length,atriums:report.atriums.length,wallChecks,wallGroups:wallGroups.length,deckChecks,slabEdgesChecked,jointChecks,joints:report.joints.length,height:result.height,footprint:result.footprintArea,outside:result.outside};rows.push(row);console.log('PASS',row);
   if(output)fs.writeFileSync(path.join(output,'void-'+share+'-'+zone.id+'.json'),JSON.stringify({parts:result.parts,letters:result.letters,report}));
  }finally{owned.reverse().forEach(s=>s.delete());}
 }
 if(process.argv.includes('--mixed-only')){
  for(const zone of currentMix?[]:original.site.zones){
   const assignment=original.assignments[zone.id];
   Object.keys(assignment.shares).forEach(k=>assignment.shares[k]=0);
   if(process.argv.includes('--four-gathering')){
    for(const t of ['inserted-plate','vertical-walls','room-within-volume','void-field'])assignment.shares[t]=25;
   }else{assignment.shares['void-field']=25;assignment.shares['vertical-walls']=75;}
  }
  const {generateContinuousSite}=require(root+'continuousDesign.ts');
  const started=Date.now();
  const batch=await generateContinuousSite(original,registry,()=>null,s=>console.log(s));
  for(const r of batch.records){
   const v=r.architecture.validation,member=r.architecture.provenance.members.find(m=>m.typology==='void-field');
   assert.equal(v.connectedBodies,1);assert.ok(v.outsideArea<.1&&v.protectedArea<.01);
   assert.ok(member.voidField.atriums.length>0);assert.ok(member.voidField.atriums.every(a=>a.views.every(v=>v.clear)));
   const row={mixed:true,zone:r.architecture.zoneId,validation:v,atriums:member.voidField.atriums.length,generationMilliseconds:Date.now()-started};
   rows.push(row);console.log('PASS mixed',row);
   if(output)fs.writeFileSync(path.join(output,'mixed-'+r.architecture.zoneId+'.json'),JSON.stringify({parts:r.architecture.components,letters:r.orientation.components}));
  }
 }
 if(output)fs.writeFileSync(path.join(output,process.argv.includes('--mixed-only')?'mixed-validation.json':'validation.json'),JSON.stringify(rows,null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
