// Run with node scripts/test-polygon-workspaces.cjs. Add --matrix for 3 seeds x 135 fields. No saved studies are read or written.
// Add --miami-seeds for both Miami polygons and all five Workspaces on seeds 2041–2046.
// --miami-allocations tests all 144 zone layouts across three share mixes and four clustering settings.
// --miami-controls also tests manual density, Void-Edge distribution and independent replay.
// --miami-placement tests comparison, alternative fields, mixed height bands and independent replay.
// --miami-independent tests blocked neighbours, placement changes and strategy selection.
// --miami-geometry checks 60 individual geometry-informed Workspace selections.
// --miami-unequal checks narrow-territory retries, exported containment and manual region counts.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
require('./ts-test-register.cjs');
const dir='../src/components/polygonExperiment/';
const T=require(dir+'territories'),model=require(dir+'model'),registry=require(dir+'polygonRegistry').default;
const {WORKSPACE_TYPOLOGIES,WORKSPACE_DEFAULT_FIELDS,workspaceRulesetIds}=require('../src/components/workspaceDualRulesets');
const {previewRegionDensity,generateContinuousSite,generateSingleFlatDeep,prepareTerritoryComparison,prepareWorkspacePreview,workspaceFitInput,workspacePlans,fixedVoidEdgeIssue}=require(dir+'continuousDesign');
const {projectMesh}=require(dir+'continuousFormation');
const {formOffice}=require(dir+'workspaceStudy');
const {planWorkspaceField}=require(dir+'protoWorkspace');
const ids=WORKSPACE_TYPOLOGIES.map(([id])=>id);
const rectangle=(x,y,w,d)=>[[x,y],[x+w,y],[x+w,y+d],[x,y+d]];
const tiers=['cascaded-terraced-plates','folded-undulating-work-surface'];
const {buildNativeFlatDeep,formFlatDeep}=require(dir+'flatDeepFormation');
const {arrangeOfficeLetters}=require('../src/components/officeWorkspaceRules');
const {formBoundary,buildBoundaryFromLetters}=require(dir+'flatDeepBoundaryArchitecture');
const {letterTip,measuredPierPitch}=require(dir+'flatDeepBoundaryLetters');
const {inside}=require(dir+'tieredBoundary');
const {WORKSPACE_FIELD_PRESETS}=require('../src/components/workspaceDualRulesets');
const options={coverage:100,setback:0,separation:0,spread:false,minimum:20};
// A footprint test alone cannot see gaps above a wider ground ellipse.
function checkVoidEdgePlatform(api,region,result){
 const levels=result.layers.filter(l=>l.name.endsWith('-u-derived-level-10'));
 assert.equal(levels.length,result.office.studies.length);
 const owned=[],own=s=>{owned.push(s);return s;};
 try{
  const cores=own(api.CrossSection.union(levels.map(l=>own(new api.CrossSection([l.contours[1]],'EvenOdd')))));
  const expected=own(region.subtract(cores)),actual=own(result.solid.slice(levels[0].top-.1));
  assert.ok(cores.area()>0);
  assert.ok(own(expected.subtract(actual)).area()<.001,'Gaps at the rotated second plates');
  assert.ok(own(actual.subtract(expected)).area()<.001,'Infill entered a core or left the site');
 }finally{owned.reverse().forEach(s=>s.delete());}
}
function fieldCase(api,id,width,depth,height,seed){
 const region=api.CrossSection.square([width,depth],true);
 const bands=[{section:region,cap:height,id:'local',role:'height'}];
 const field={width,depth,height},flat=id==='flat-deep-plan-plate';
 const build=()=>flat?formFlatDeep(api,region,[0,0],0,[0,0],bands,height,options)
  :formOffice(api,id,'adaptive',region,[0,0],0,bands,height,0,undefined,false,[],seed);
 let result;
 try{
  const side=Math.min(width,depth);
  if(side===20&&(id==='open-hall-workspace'||id==='void-edge-workspace')){
   assert.throws(()=>planWorkspaceField(id,field,seed),/LA-10|does not fit|20 ft/);
   assert.throws(build,/No complete Workspace field/);
   return 'rejected';
  }
  if(flat&&seed===1){
   const owned=[];
   try{
    const native=buildNativeFlatDeep(api,value=>{owned.push(value);return value;},field);
    assert.deepEqual(native.field,field);
    assert.deepEqual(native.placements,arrangeOfficeLetters([],id,12,[0,0,0],field).placements);
   }finally{owned.reverse().forEach(v=>v.delete());}
  }
  const ref=flat?arrangeOfficeLetters([],id,12,[0,0,0],field):planWorkspaceField(id,field,seed);
  result=build();
  assert.equal(result.solid.status(),'NoError');
  assert.ok(result.solid.volume()>0&&result.outside<.001&&result.height<=height+.001);
  if(id==='void-edge-workspace')checkVoidEdgePlatform(api,region,result);
  const expected=id==='open-hall-workspace'||id===tiers[1]?[side,side,height]:[width,depth,height];
  const fields=flat?result.nativeField.poses.map(p=>p.fieldFeet):result.office.studies;
  assert.deepEqual(fields.map(f=>[f.width,f.depth,f.height]),[expected]);
  assert.equal(result.letters.length,ref.placements.length);
  assert.ok((flat?result.nativeField.letterOutsideFeet2:result.office.letterOutside)<.001);
  if(flat)assert.ok(result.nativeField.fieldReports.every(r=>Object.values(r).every(stage=>stage.overall==='pass')));
  else assert.ok(result.office.checks.every(c=>c.passed));
  return result.office?.checks.some(c=>c.id==='Void-Edge site rotation')?'turned':'matched';
 }finally{result?.solid.delete();region.delete();}
}
function fieldMatrix(api){
 for(const seed of [1,19,42]){
  const counts={matched:0,turned:0,rejected:0};
  for(const id of ids)for(const w of WORKSPACE_FIELD_PRESETS)for(const d of WORKSPACE_FIELD_PRESETS)for(const h of WORKSPACE_FIELD_PRESETS){
   try{counts[fieldCase(api,id,w,d,h,seed)]++;}
   catch(e){throw Error([seed,id,w,d,h].join(' / '),{cause:e});}
  }
  assert.equal(counts.rejected,30);
  assert.equal(counts.turned,seed===42?3:0);
  console.log('PASS 135 fields, seed',seed,counts);
 }
}
function siteLimits(api){
 const area=api.CrossSection.square([40,60],true);
 const turn=area.rotate(90);
 const part=api.CrossSection.square([10,10],true);
 const bands=[{id:'low',role:'height',section:part,cap:40}];
 function check(result,verify){try{verify(result);}finally{result.solid.delete();}}
 try{
  for(const height of [20,40]){
   check(formOffice(api,'void-edge-workspace','native',area,[0,0],0,[],height,0,undefined,false,[],2041),
    r=>checkVoidEdgePlatform(api,area,r));
  }
  for(const shape of [area,turn]){
   check(formOffice(api,'open-hall-workspace','boundary',shape,[0,0],0,bands,60,0),r=>{
    assert.ok(r.layers.some(l=>l.name.endsWith('-hall-two-face')&&l.contours[0].length===6));
    assert.ok(r.height<=40&&r.outside<.001&&r.office.letterOutside<.001);
   });
   check(formOffice(api,tiers[0],'adaptive',shape,[0,0],0,bands,60,0,undefined,false,[],19),r=>{
    assert.equal(r.office.studies[0].height,40);
    assert.equal(r.office.studies[0].width*r.office.studies[0].depth,2400);
   });
  }
  for(const cap of [32,48,60,72]){
   const local=[{...bands[0],cap}],limit=Math.min(60,cap);
   for(const proportional of [false,true]){
    check(formBoundary(api,area,[0,0],0,local,72,options,proportional),r=>{
     assert.ok(Math.abs(r.height-(limit-.05))<.001&&r.outside<.001);
     assert.ok(Math.abs(r.footprintArea-2400)<.001&&r.boundary.letterOutside<.001);
     assert.ok(Math.abs(r.boundary.components[0].mezzanineArea-60*(proportional?20:16))<.001);
    });
   }
   // The outside halves of five pier pairs add 15.12 ft² beyond the slab.
   // At 84% the slab alone would fit, but the full projection needs a shorter field.
   for(const coverage of [100,84]){
    check(formFlatDeep(api,area,[0,0],0,[0,0],local,72,{...options,coverage}),r=>{
     const depth=coverage===100?60:59;
     assert.deepEqual(r.nativeField.poses.map(p=>p.fieldFeet),[{width:40,depth,height:limit}]);
     assert.equal(r.letters.length,36+4*5);
     assert.ok(Math.abs(r.footprintArea-(36*(depth-4)+5*1.68*1.8))<.001);
     assert.ok(r.footprintArea<=area.area()*coverage/100+.001&&r.outside<.001);
    });
   }
  }
  console.log('PASS two-face hall, local height bands, Flat-Deep boundary heights and adaptive coverage including edge piers');
 }finally{part.delete();turn.delete();area.delete();}
}
function flatBoundaryChecks(api){
 const outer=[[0,0],[128,0],[150,49],[95,70],[85,120],[0,106]];
 const court=[[27,33],[25,55],[50,56],[54,37]];
 const region=new api.CrossSection([outer,court],'NonZero');
 try{
  for(const proportional of [false,true])for(const setback of [0,2]){
   const expected=region.offset(-setback,'Miter',2);
   const r=formBoundary(api,region,[0,0],0,[],40,{...options,setback},proportional);
   try{
    assert.ok(Math.abs(r.footprintArea-expected.area())<.001);
    assert.ok(r.outside<.001&&r.boundary.letterOutside<.001);
    assert.equal(new Set(r.boundary.checks.filter(c=>c.passed).map(c=>c.id)).size,20);
    const arrangement=JSON.parse(JSON.stringify(r.boundary.arrangement));
    const replay=buildBoundaryFromLetters(api,arrangement,[0,0],0);
    try{
     assert.deepEqual(replay.parts,r.parts);
     const floor=new api.CrossSection(replay.layers[0].contours,'NonZero');
     const missing=expected.subtract(floor),extra=floor.subtract(expected);
     try{assert.ok(missing.area()+extra.area()<.001);}finally{missing.delete();extra.delete();floor.delete();}
    }finally{replay.solid.delete();}
    const guide=arrangement.guides.find(g=>g.role==='ground'&&g.seat);
    const before=letterTip(guide);
    guide.position[0]+=.5;
    assert.ok(Math.abs(letterTip(guide)[0]-before[0]-.5)<1e-7);
   }finally{r.solid.delete();expected.delete();}
  }
 }finally{region.delete();}
 console.log('PASS Flat-Deep perimeter, courtyard, explicit setbacks and seated L replay');
}
// Measure finished geometry, including terminal returns, perpendicular to each
// tier's shared step wall. The travel limit applies to the full projection.
function checkCascadedLengths(layers,checks,routeLength){
 const forks=checks.filter(c=>c.id==='V rails and connector');
 const limits=checks.filter(c=>c.id==='Tier length');
 assert.equal(forks.length,limits.length);
 const byStep=forks.flatMap((fork,i)=>{
  const [,up,down]=fork.measurement.match(/(\d+) rising and (\d+) descending/);
  const limit=Number(limits[i].measurement.match(/limit ([\d.]+) ft/)[1]);
  if(routeLength)assert.ok(Math.abs(limit-Math.max(20,routeLength/(2*forks.length)))<.006);
  return Array(Number(up)+Number(down)).fill(limit);
 });
 const byName=new Map(layers.map(l=>[l.name,l]));
 const steps=layers.filter(l=>l.name.includes('-cascade-tier-'));
 assert.ok(steps.length>0);
 assert.equal(steps.length,byStep.length);
 for(const [i,step] of steps.entries()){
  const wall=byName.get(step.name.replace('-cascade-tier-','-cascade-wall-'));
  assert.ok(wall,step.name+' needs a shared wall');
  const ring=wall.contours[0];
  const [dx,dy]=ring.map(([x,y],i)=>{
   const [a,b]=ring[(i+1)%ring.length];
   return [a-x,b-y];
  }).sort((a,b)=>Math.hypot(...b)-Math.hypot(...a))[0];
  const projected=step.contours.flat().map(([x,y])=>(x*dy-y*dx)/Math.hypot(dx,dy));
  const length=Math.max(...projected)-Math.min(...projected);
  assert.ok(length<=byStep[i]+.006,step.name+' reached '+length+' ft');
 }
 return steps.length;
}
// Measure the low-to-high direction on built terraces, independently of
// the fitter's V angles. Reversing the street end must reverse every pair.
function cascadedTravelChecks(api){
 for(const angle of [0,30])for(const sign of [1,-1]){
  const owned=[],own=x=>{owned.push(x);return x;};
  try{
   const box=(x,w)=>own(own(new api.CrossSection([rectangle(x,-25,w,50)])).rotate(angle));
   const region=box(-70,140);
   const bands=[-1,1].map(side=>({
    section:box(side<0?-70:35,35),cap:20,id:String(side),role:side===sign?'water':'street'
   }));
   const fit=formOffice(api,tiers[0],'boundary',region,[0,0],0,bands,20,0,undefined,false,[],2041);
   own(fit.solid);
   const steps=fit.layers.filter(l=>l.name.includes('-cascade-tier-'));
   const checks=fit.office.checks.filter(c=>c.id==='Cascaded travel');
   assert.ok(checks.length>=2);
   assert.equal(new Set(checks.map(c=>c.measurement.split(' in local')[0])).size,1);
   const radians=angle*Math.PI/180;
   function station(step){
    const values=step.contours.flat().map(([x,y])=>sign*(x*Math.cos(radians)+y*Math.sin(radians)));
    return (Math.max(...values)+Math.min(...values))/2;
   }
   let index=0;
   for(const fork of fit.office.checks.filter(c=>c.id==='V rails and connector')){
    const [,up,down]=fork.measurement.match(/(\d+) rising and (\d+) descending/);
    const count=Number(up)+Number(down);
    const pair=steps.slice(index,index+count).sort((a,b)=>a.top-b.top);
    index+=count;
    for(let j=1;j<count;j++)assert.ok(station(pair[j])>station(pair[j-1]),'Cascaded tier turns back toward entry');
   }
   assert.ok(fit.missing<.001&&fit.outside<.001);
   checkCascadedLengths(fit.layers,fit.office.checks,140);
   const measured=steps.reduce((area,t)=>area+own(new api.CrossSection(t.contours,'NonZero')).area(),0);
   const coverage=fit.office.checks.find(c=>c.id==='Cascaded stepped coverage');
   assert.ok(Math.abs(measured-parseFloat(coverage.measurement))<.01);
   assert.ok(measured>140*50*.25,'Expected at least a quarter of the long site to be stepped');
  }finally{owned.reverse().forEach(p=>p.delete());}
 }
 console.log('PASS Cascaded street-to-water travel on rotated and reversed territories');
}
function steppedBoundaryChecks(api){
 for(const id of tiers)for(const seed of [1,19,42,77,2041]){
  const owned=[],own=x=>{owned.push(x);return x;};
  try{
   const piece=own(new api.CrossSection([[[-53,-42],[54,-42],[68,44],[-15,59],[-53,20]],rectangle(39,-32,7,8).reverse()],'NonZero'));
   const site=seed===42?own(own(api.CrossSection.square([122,82],true)).rotate(22)):seed===2041||seed===77?own(api.CrossSection.square(seed===77?20:40,true)):piece;
   const setback=seed===19?1:0;
   const allowed=own(site.offset(-setback,'Miter'));
   const bands=[{section:own(new api.CrossSection([rectangle(-51,-40,4,5)])),cap:40,id:'edge',role:'height'}];
   const fit=formOffice(api,id,'boundary',site,[0,0],0,bands,60,setback,undefined,seed===42,[],seed);
   own(fit.solid);
   assert.equal(fit.office.studies.length,1);
   for(const part of fit.parts){
    if(part.id.includes('-wall-'))assert.equal(part.sources.length,4);
    if(part.id.includes('-column-'))assert.equal(part.sources.length,1);
   }
   assert.ok(fit.office.checks.every(c=>c.passed)&&fit.office.letterOutside<.001);
   assert.ok(fit.height<=(site===piece||seed===42?40:60)&&fit.outside<.001&&fit.solid.status()==='NoError');
   assert.equal(fit.solid.decompose().map(own).filter(p=>p.volume()>1e-5).length,1);
   const layer=l=>own(new api.CrossSection(l.contours,'NonZero'));
   const base=fit.layers.find(l=>l.name.endsWith('-ground')),roof=fit.layers.find(l=>l.name.endsWith('-roof'));
   const steps=fit.layers.filter(l=>/cut-plate-|cascade-tier-/.test(l.name));
   assert.ok(steps.length&&fit.layers.some(l=>l.name.includes('wall-')));
   assert.ok(steps.every(l=>l.top!==base.top&&roof.top-l.top>=9));
   const tierFoot=own(api.CrossSection.union(steps.map(layer)));
   const floors=own(layer(base).add(tierFoot));
   assert.ok(own(allowed.subtract(floors)).area()<.001&&own(floors.subtract(allowed)).area()<.001);
   assert.ok(Math.abs(fit.footprintArea-allowed.area())<.001);
   const roofSlice=own(fit.solid.slice(roof.top-.05));
   if(id===tiers[0]){
    const pairs=fit.office.checks.filter(c=>c.id==='V rails and connector').length;
    assert.ok(seed===77||seed===2041 ? pairs===1 : pairs>1);
    assert.equal(fit.letters.filter(l=>l.letter==='V').length,2*pairs);
    assert.equal(layer(base).decompose().map(own).filter(g=>g.area()>.001).length,1);
    assert.ok(checkCascadedLengths(fit.layers,fit.office.checks)>=pairs*2);
    assert.ok(steps.some(l=>l.top>base.top)&&steps.some(l=>l.top<base.top));
    assert.ok(own(tierFoot.intersect(roofSlice)).area()<.001);
    assert.ok(own(layer(base).subtract(roofSlice)).area()<.001);
   }else{
    const retained=layer(base).area()/allowed.area();
    assert.ok(retained>=.4&&retained<=.7);
    assert.ok(own(allowed.subtract(roofSlice)).area()<.001);
    const cols=fit.layers.filter(l=>l.name.includes('-grid-column-'));
    assert.ok(cols.length>0);
    if(seed!==2041&&seed!==77){
     const xs=cols.map(l=>l.contours[0][0][0]);
     assert.ok(Math.max(...xs)-Math.min(...xs)>60);
    }
   }
  }finally{owned.reverse().forEach(p=>p.delete());}
 }
 console.log('PASS polygon-first terraces, connected bases, roof cuts, columns, court, setback, rotation and height cap');
}
// Inspect the built post centers and the traced roof independently of the
// fitter. A missing perimeter post can leave the area report unchanged.
function checkUndulatingGrid(layers){
 const roofs=layers.filter(l=>l.typology===tiers[1]&&l.name.endsWith('-roof'));
 assert.ok(roofs.length);
 for(const roof of roofs){
  const prefix=roof.name.slice(0,-4)+'grid-column-';
  const posts=layers.filter(l=>l.name.startsWith(prefix)).map(l=>{
   const ring=l.contours[0];
   return [0,1].map(i=>ring.reduce((s,p)=>s+p[i],0)/ring.length);
  });
  assert.ok(posts.length);
  const [x0,y0]=posts[0],nodes=new Set();
  for(const [x,y] of posts){
   const i=Math.round((x-x0)/15),j=Math.round((y-y0)/15);
   assert.ok(Math.hypot(x-x0-15*i,y-y0-15*j)<1e-5);
   nodes.add(i+','+j);
  }
  assert.equal(nodes.size,posts.length);
  const xs=roof.contours.flat().map(p=>p[0]),ys=roof.contours.flat().map(p=>p[1]);
  for(let i=Math.ceil((Math.min(...xs)-x0)/15);i<=(Math.max(...xs)-x0)/15;i++)
   for(let j=Math.ceil((Math.min(...ys)-y0)/15);j<=(Math.max(...ys)-y0)/15;j++){
    if(inside([x0+15*i,y0+15*j],roof.contours))assert.ok(nodes.delete(i+','+j),'missing post on the 15 ft grid');
   }
  assert.equal(nodes.size,0);
 }
}
function checkSavedAreas(api,state,outputs){
 const restored=model.loadState(JSON.stringify({...state,territoryByZone:outputs.territoryByZone}));
 for(const zone of restored.site.zones.filter(z=>z.enabled)){
  const entry=restored.territoryByZone[zone.id],plan=entry.results.area;
  const c=T.compositionControls(T.hallControls(entry.controls,true)),assignment=restored.assignments[zone.id];
  const current=(p,controls=c,a=assignment)=>T.currentTerritoryResult(restored.site,zone,a,controls,p);
  const prepared=T.generateTerritories(api,restored.site,zone,assignment,c,'area',registry,plan);
  assert.equal(prepared,plan);
  const draft=restored.generation.zones[JSON.stringify([restored.site.fingerprint,zone.id])];
  const inputs={site:restored.site,zone,assignment,controls:c,draft,rules:null};
  assert.equal(plan.workspaceFit.input,workspaceFitInput(inputs,plan));
  if(!draft.letterTargets)assert.equal(plan.workspaceFit.input,workspaceFitInput({...inputs,draft:{...draft,letterTargets:{}}},plan));
  assert.notEqual(plan.workspaceFit.input,workspaceFitInput({...inputs,draft:{...draft,letterTargets:{[tiers[0]]:211}}},plan));
  assert.equal(plan.signature,outputs.records.find(r=>r.architecture.zoneId===zone.id).architecture.provenance.territorySignature);
  assert.ok(current(plan)&&!T.needsWorkspaceRefit(plan,c));
  const changed=structuredClone(plan);
  changed.territories[0].contours[0][0][0]+=.25;
  assert.ok(!current(changed)&&!current(plan,{...c,seed:c.seed+1})&&!current(plan,{...c,clustering:(c.clustering+1)%101}));
  const mix=structuredClone(assignment);
  mix.shares[ids[0]]--;mix.shares[ids[1]]++;
  assert.ok(!current(plan,c,mix));
 }
}
// Check the platform itself, since a lower floor can mask missing infill in projection.
function checkMiamiVoidEdge(api,region,origin,layers,studies,label){
 const owned=[],own=s=>{owned.push(s);return s;};
 const section=rings=>own(new api.CrossSection(rings.map(r=>r.map(([x,y])=>[x-origin[0],y-origin[1]])),'NonZero'));
 const pieces=s=>s.decompose().map(own).filter(p=>p.area()>.001);
 try{
  const levels=layers.filter(l=>l.name.endsWith('-u-derived-level-10'));
  const infill=layers.filter(l=>l.name.startsWith('void-edge-workspace-level-two-'));
  assert.equal(levels.length,studies.length,label+' missing plate');
  const holes=levels.map(l=>section([l.contours[1]]));
  assert.ok(holes.every(s=>s.area()>1),label+' missing core opening');
  const cores=own(api.CrossSection.union(holes));
  const deck=own(api.CrossSection.union([...levels,...infill].map(l=>section(l.contours))));
  assert.ok(own(own(region.subtract(cores)).subtract(deck)).area()<.001,label+' gap at second plate');
  assert.ok(own(cores.intersect(deck)).area()<.001,label+' blocked core');
  assert.equal(pieces(region).length,1,label+' split Void-Edge allocation');
  assert.equal(pieces(deck).length,1,label+' disconnected platform');
  assert.equal(pieces(own(deck.offset(-.0001,'Miter'))).length,1,label+' narrow platform connection');
 }finally{owned.reverse().forEach(s=>s.delete());}
}
function checkMiamiCoverage(api,site,outputs,seed,assignments){
 assert.equal(outputs.records.length,2);
 for(const {architecture:a,orientation:o} of outputs.records){
  const z=site.zones.find(p=>p.id===a.zoneId);
  const plan=outputs.territoryByZone[z.id].results.area;
  assert.equal(o.parameters.seed,seed);
  assert.ok(plan.metrics.valid&&plan.metrics.maxAreaError<=T.allocationAreaTolerance(plan.allocatableArea));
  assert.ok(a.validation.missingFeet2<.01,seed+' '+z.name+' has uncovered ground');
  assert.ok(a.validation.allocatedHeightChecked&&a.validation.outsideArea<.01&&a.validation.protectedArea<.01);
  assert.deepEqual(new Set(a.provenance.members.map(m=>m.typology)),new Set(ids));
  assert.equal(a.provenance.distributeWorkspaceForms,true);
  assert.equal(a.provenance.members.find(m=>m.typology==='void-edge-workspace').office.distributed,true);
  for(const m of a.provenance.members)assert.equal(m.sourceCount,plan.workspaceFit.density[m.typology].placed);
  for(const t of tiers)assert.ok(plan.workspaceFit.density[t].counts.length>0,'Missing density options for '+t);
  checkUndulatingGrid(a.planLayers);
  const flat=a.provenance.members.find(m=>m.typology==='flat-deep-plan-plate').boundary;
  assert.ok(measuredPierPitch(flat.arrangement)<=12.000001);
  assert.ok(flat.arrangement.guides.filter(g=>g.role==='pier').every(g=>g.size===2));
  const origin=[0,1].map(k=>(Math.min(...z.polygon.map(p=>p[k]))+Math.max(...z.polygon.map(p=>p[k])))/2);
  const projection=projectMesh(api,a.architecture,origin);
  try{
   for(const m of a.provenance.members){
    const label=[seed,z.name,m.name].join(' · ');
    const rules=m.office??m.boundary;
    assert.ok(m.outsideFeet2<.001&&rules.letterOutside<.001&&rules.checks.every(c=>c.passed),label);
    assert.ok(m.heightFeet<=m.heightCapFeet+.0001,label);
    const percent=assignments?.[z.id].shares[m.typology]??20;
    assert.equal(m.allocatedPercent,percent);
    assert.ok(Math.abs(m.territoryAreaFeet2-plan.allocatableArea*percent/100)<T.allocationAreaTolerance(plan.allocatableArea),label+' changed its share');
    // Check each member independently and again after the coplanar site join.
    assert.ok(Math.abs(m.footprintAreaFeet2-m.territoryAreaFeet2)<.001,label+' lost territory before joining');
    const t=plan.territories.find(t=>t.typology===m.typology);
    const region=new api.CrossSection(t.contours.map(r=>r.map(([x,y])=>[x-origin[0],y-origin[1]])),'NonZero');
    const gap=region.subtract(projection);
    try{
     if(m.typology==='void-edge-workspace')checkMiamiVoidEdge(api,region,origin,a.planLayers,rules.studies,label);
     if(m.typology===tiers[0]){
      const pairs=rules.checks.filter(c=>c.id==='V rails and connector').length;
      assert.equal(rules.studies.reduce((n,s)=>n+s.holes,0),2*pairs,label+' recorded roof cuts');
     }
     assert.ok(gap.area()<.01,label+' left '+gap.area()+' ft² after joining');
     assert.ok(m.missingFeet2>=0&&Math.abs(m.missingFeet2-gap.area())<.01,label+' footprint and site join disagree');
    }
    finally{gap.delete();region.delete();}
   }
  }finally{projection.delete();}
  console.log('PASS Miami coverage',seed,z.name,'all five workspaces');
 }
}
async function miamiControls(api,state){
 const id='void-edge-workspace';
 const s=structuredClone(state),site=s.site,south=site.zones[1];
 for(const z of site.zones)z.enabled=z===south;
 const draft=s.generation.zones[JSON.stringify([site.fingerprint,south.id])];
 const prepare=(seed,clustering)=>{
  const controls={...T.compositionControls(T.hallControls(undefined,true)),seed,clustering};
  const area=T.generateTerritories(api,site,south,s.assignments[south.id],controls,'area',registry);
  s.territoryByZone[south.id]={controls,results:{area}};
  assert.equal(area.territories.find(t=>t.typology===id).components,1);
  return area;
 };
 const run=async(type,plan)=>{
  const saved=model.loadState(JSON.stringify(s));
  const territory=plan.territories.find(t=>t.typology===type);
  const {architecture:a}=await generateSingleFlatDeep(saved,registry,saved.site.zones[1],null,territory.id,type);
  assert.equal(a.provenance.territorySignature,plan.signature);
  const m=a.provenance.members[0];
  assert.ok(m.office.checks.every(c=>c.passed)&&m.office.letterOutside<.001&&m.outsideFeet2<.001);
  assert.equal(m.allocatedPercent,20);
  assert.ok(Math.abs(m.territoryAreaFeet2-m.footprintAreaFeet2)<.01);
  if(type===id){
   const region=new api.CrossSection(territory.contours,'NonZero');
   try{checkMiamiVoidEdge(api,region,[0,0],a.planLayers,m.office.studies,'reopened single');}finally{region.delete();}
  }
  return {m,hash:a.geometryHash,spread:a.provenance.distributeWorkspaceForms};
 };
 const full=prepare(2041,100);
 const automatic=await run(id,full);
 draft.distributeWorkspaceForms=false;
 const compact=await run(id,full);
 draft.distributeWorkspaceForms=true;
 const distributed=await run(id,full);
 assert.equal(compact.m.office.studies.length,1);
 assert.ok(distributed.m.office.studies.length>1);
 assert.equal(automatic.hash,distributed.hash);
 assert.deepEqual([automatic.spread,compact.spread,distributed.spread],[true,false,true]);
 assert.notEqual(automatic.hash,compact.hash);
 console.log('PASS independent Void-Edge, compact and distributed stacks',compact.m.office.studies.length,distributed.m.office.studies.length);
 draft.letterTargets={[id]:100};
 const manualEdge=await run(id,full);
 assert.deepEqual(manualEdge.m.office.studies.map(study=>study.height),[40,40]);
 assert.equal(manualEdge.m.sourceCount,112);
 delete draft.letterTargets;
 delete draft.distributeWorkspaceForms;
 const split=prepare(2042,51);
 const single=await run(id,split);
 const counts=[];
 for(const type of tiers){
  delete draft.letterTargets;
  const auto=await run(type,split);
  draft.letterTargets={[type]:100};
  const manual=await run(type,split);
  assert.equal(manual.m.letterTarget,100);
  assert.ok(Math.abs(manual.m.sourceCount-100)<Math.abs(auto.m.sourceCount-100));
  assert.ok(manual.m.office.checks.some(c=>c.id==='Manual letter target'));
  counts.push(manual.m.sourceCount);
  console.log('PASS density',type,auto.m.sourceCount,'to',manual.m.sourceCount);
 }
 draft.letterTargets={...Object.fromEntries(tiers.map(type=>[type,100])),'flat-deep-plan-plate':100};
 const entry=s.territoryByZone[south.id];
 const inputs={site,zone:south,assignment:s.assignments[south.id],controls:entry.controls,draft,rules:null};
 const preview=await prepareWorkspacePreview(inputs,registry,split);
 entry.results.area=preview;
 assert.equal(await prepareWorkspacePreview(inputs,registry,preview),preview);
 for(const type of tiers){
  const choices=preview.workspaceFit.density[type].counts;
  assert.ok(choices.length>1&&choices.some(n=>n>100));
  assert.ok(choices.includes(preview.workspaceFit.density[type].placed));
 }
 const outputs=await generateContinuousSite(model.loadState(JSON.stringify(s)),registry,()=>null,()=>{});
 checkSavedAreas(api,s,outputs);
 const a=outputs.records[0].architecture,members=a.provenance.members;
 assert.deepEqual(outputs.territoryByZone[south.id].results.area.territories,preview.territories);
 const flat=members.find(m=>m.typology==='flat-deep-plan-plate');
 assert.equal(flat.letterTarget,100);
 assert.ok(flat.boundary.territoryCoveragePercent>99.999&&Math.abs(flat.territoryAreaFeet2-flat.footprintAreaFeet2)<.01);
 const highest=preview.workspaceFit.density[flat.typology].counts.at(-1);
 assert.ok(highest>flat.sourceCount);
 const denseState=model.loadState(JSON.stringify(s));
 denseState.generation.zones[JSON.stringify([site.fingerprint,south.id])].letterTargets[flat.typology]=highest;
 const dense=await generateSingleFlatDeep(denseState,registry,denseState.site.zones[1],null,flat.territory,flat.typology);
 assert.equal(dense.architecture.provenance.members[0].sourceCount,highest);
 assert.ok(Math.abs(dense.architecture.provenance.members[0].footprintAreaFeet2-flat.territoryAreaFeet2)<.01);
 assert.deepEqual(tiers.map(type=>members.find(m=>m.typology===type).sourceCount),counts);
 assert.ok(members.every(m=>m.allocatedPercent===20&&m.outsideFeet2<.001));
 assert.equal(a.provenance.territorySignature,split.signature);
 const edge=members.find(m=>m.typology===id);
 assert.deepEqual(edge.office.studies,single.m.office.studies);
 const region=new api.CrossSection(split.territories.find(t=>t.typology===id).contours,'NonZero');
 try{checkMiamiVoidEdge(api,region,[0,0],a.planLayers,edge.office.studies,'manual targets');}finally{region.delete();}
 console.log('PASS manual targets, saved territory and independent/full platform agreement');
 const parts=prepare(2044,50).territories.find(t=>t.typology===tiers[0]);
 const origin=[0,1].map(k=>(Math.min(...south.polygon.map(p=>p[k]))+Math.max(...south.polygon.map(p=>p[k])))/2);
 const shape=new api.CrossSection(parts.contours.map(r=>r.map(([x,y])=>[x-origin[0],y-origin[1]])),'NonZero');
 try{
  const build=target=>formOffice(api,tiers[0],'boundary',shape,origin,0,[],48,0,target,false,[],2044);
  const auto=build(),counts=auto.letterCounts;
  auto.solid.delete();
  assert.ok(auto.office.studies.length>1&&counts.length>1&&counts.every(n=>n>100));
  for(const target of counts){
   const result=build(target);
   try{assert.equal(result.letters.length,target);assert.ok(result.missing<.01&&result.outside<.001);}
   finally{result.solid.delete();}
  }
  console.log('PASS all split Cascaded density choices',counts);
 }finally{shape.delete();}
 const north=site.zones[0];
 north.enabled=true;south.enabled=false;
 const controls={...T.compositionControls(T.hallControls(undefined,true)),seed:2044,clustering:65};
 const assignment=s.assignments[north.id];
 const initial=T.generateTerritories(api,site,north,assignment,controls,'area',registry);
 const northDraft=s.generation.zones[JSON.stringify([site.fingerprint,north.id])];
 const fitted=await prepareWorkspacePreview({site,zone:north,assignment,controls,draft:northDraft,rules:null},registry,initial);
 assert.notEqual(fitted.signature,initial.signature);
 s.territoryByZone[north.id]={controls,results:{area:fitted}};
 const replay=await generateContinuousSite(model.loadState(JSON.stringify(s)),registry,()=>null,()=>{});
 assert.deepEqual(replay.territoryByZone[north.id].results.area.territories,fitted.territories);
 checkSavedAreas(api,s,replay);
 console.log('PASS 2044 preview, saved boundaries and final refitted territory agreement');
}
async function independentPlacement(api,state){
 const O='open-hall-workspace',D='flat-deep-plan-plate',V='void-edge-workspace',K=tiers[0],U=tiers[1];
 function fixture(index,seed,clustering,shares=[20,20,20,20,20]){
  const s=structuredClone(state),site=s.site,zone=site.zones[index];
  site.zones.forEach(z=>{z.enabled=z===zone;});
  const draft=s.generation.zones[JSON.stringify([site.fingerprint,zone.id])];
  const assignment=s.assignments[zone.id];
  [O,D,V,K,U].forEach((type,i)=>{assignment.shares[type]=shares[i];});
  const controls={...T.compositionControls(T.hallControls(undefined,true)),seed,clustering};
  const entry=s.territoryByZone[zone.id]={controls,results:{}};
  const make=(strategy='area')=>T.generateTerritories(api,site,zone,assignment,entry.controls,strategy,registry);
  return {s,site,zone,draft,assignment,controls,entry,make};
 }
 const solo=(s,z,plan,id)=>generateSingleFlatDeep(s,registry,z,null,plan.territories.find(t=>t.typology===id).id,id);
 for(const seed of [2041,2045]){
  const {s,zone,draft,assignment,entry,make}=fixture(0,seed,100,[25,25,20,25,5]);
  draft.officeModes[U]='native';
  const initial=entry.results.area=make();
  const before=structuredClone(assignment.shares);
  await assert.rejects(generateContinuousSite(s,registry,()=>null,()=>{}),/Undulating.*3600.*5%/);
  const legacy=await solo(s,zone,initial,D);
  const prepared=await prepareTerritoryComparison(s,registry,zone,()=>null);
  assert.match(prepared.results.area.workspaceIssue,/Undulating.*3600/);
  assert.equal(prepared.results.area.workspaceFit,undefined);
  assert.equal(prepared.results.area.signature,initial.signature);
  s.territoryByZone[zone.id]=prepared;
  const reopened=model.loadState(JSON.stringify(s)),z=reopened.site.zones[0];
  const result=await solo(reopened,z,initial,D);
  const a=result.architecture,m=a.provenance.members[0];
  assert.equal(a.geometryHash,legacy.architecture.geometryHash);
  assert.equal(result.orientation.geometryHash,legacy.orientation.geometryHash);
  assert.equal(a.provenance.territorySignature,initial.signature);
  assert.equal(a.provenance.members.length,1);
  assert.equal(m.typology,D);
  assert.equal(m.sourceCount,seed===2041?166:164);
  assert.ok(Math.abs(m.footprintAreaFeet2-m.territoryAreaFeet2)<.01&&m.outsideFeet2<.001);
  await assert.rejects(solo(reopened,z,initial,U),/Undulating.*3600/);
  assert.deepEqual(reopened.assignments[z.id].shares,before);
  assert.deepEqual(s.assignments[zone.id].shares,before);
  console.log('PASS independent Flat-Deep with undersized native Undulating',seed,m.sourceCount,'guides',m.footprintAreaFeet2.toFixed(2),'square feet');
 }
 {
  const {s,zone,draft,entry,make}=fixture(1,2041,100);
  const geometry=entry.results.geometry=make('geometry');
  draft.flatDeepMode='native';
  const initial=await solo(s,zone,geometry,D);
  const original=initial.architecture.provenance.members[0];
  assert.equal(original.nativeField.fieldCount,4);
  for(const setback of [5,10,15]){
   draft.flatDeepMode='adaptive';
   draft.flatDeepSetback=setback;
   draft.flatDeepCoverage=50;
   draft.flatDeepMode='native';
   const restored=model.loadState(JSON.stringify(s));
   const fixed=await solo(restored,restored.site.zones[1],geometry,D);
   assert.equal(fixed.architecture.geometryHash,initial.architecture.geometryHash);
   assert.equal(fixed.orientation.geometryHash,initial.orientation.geometryHash);
   assert.equal(restored.generation.zones[JSON.stringify([s.site.fingerprint,zone.id])].flatDeepSetback,setback);
  }
  zone.inputParameters.setbackFeet=10;
  const limited=await solo(s,zone,geometry,D);
  assert.equal(limited.architecture.provenance.members[0].nativeField.fieldCount,1);
  console.log('PASS fixed Flat-Deep ignores hidden setbacks, respects site setback',original.nativeField.fieldCount,'to 1');
 }
 {
  const {s,zone,draft,entry,make,assignment,controls}=fixture(0,2044,65);
  const geometry=entry.results.geometry=make('geometry'),area=entry.results.area=make();
  const before=await solo(s,zone,geometry,O);
  for(const id of ids){
   const options=workspacePlans(s,zone).plans.flatMap(p=>p.territories.filter(t=>t.typology===id).map(t=>T.workspaceRegionLabel(p.strategy,t)));
   assert.equal(options.length,2);
   assert.ok(options.some(label=>label.startsWith('Area-based'))&&options.some(label=>label.startsWith('Geometry-informed')));
  }
  draft.officeModes[O]='native';
  assert.deepEqual(workspacePlans(s,zone).plans.map(p=>p.strategy),['geometry']);
  await assert.rejects(solo(s,zone,area,O),/no longer current/);
  entry.controls=T.hallControls(controls,false);
  const nativeGeometry=entry.results.geometry=make('geometry');
  assert.deepEqual(nativeGeometry.territories,geometry.territories);
  draft.officeModes[O]='boundary';
  const restored=model.loadState(JSON.stringify(s));
  const after=await solo(restored,restored.site.zones[0],nativeGeometry,O);
  assert.equal(after.architecture.geometryHash,before.architecture.geometryHash);
  assert.equal(after.orientation.geometryHash,before.orientation.geometryHash);
  assert.equal(after.architecture.provenance.territorySignature,nativeGeometry.signature);
  assert.equal(after.fittedArea,undefined);
  assert.equal(after.orientation.components.length,117);
  entry.controls={...entry.controls,seed:2045};
  assert.equal(workspacePlans(s,zone).plans.length,0);
  await assert.rejects(solo(s,zone,nativeGeometry,O),/no longer current/);
  entry.controls=controls;
  assignment.shares[O]=21;assignment.shares[V]=19;
  assert.equal(workspacePlans(s,zone).plans.length,0);
  console.log('PASS strategy labels, Open Hall mode changes, unchanged geometry and rejection of stale seed or shares');
 }
}
async function independentGeometry(api,state){
 const edge='void-edge-workspace',undulating=tiers[1];
 let generated=0,blocked=0,rotated=0;
 for(const [index,zone] of state.site.zones.entries())for(let seed=2041;seed<=2046;seed++){
  const s=structuredClone(state),z=s.site.zones[index];
  const controls={...T.compositionControls(T.hallControls(undefined,true)),seed,clustering:100};
  const geometry=T.generateTerritories(api,s.site,z,s.assignments[z.id],controls,'geometry',registry);
  s.territoryByZone[z.id]={controls,results:{geometry}};
  const saved=model.loadState(JSON.stringify(s)),current=saved.site.zones[index];
  const issue=fixedVoidEdgeIssue(api,saved.site,current,geometry,null);
  const narrow=index===0?[2041,2045,2046].includes(seed):seed===2042;
  assert.equal(Boolean(issue),narrow);
  for(const t of geometry.territories){
   const id=t.typology,key=[zone.name,seed,id].join(' ');
   const run=()=>generateSingleFlatDeep(saved,registry,current,null,t.id,id);
   if(id===edge&&narrow){
    assert.match(issue,/Void-Edge.*fixed 40 × 40 ft/);
    await assert.rejects(run(),error=>error.message===issue);
    blocked++;
    continue;
   }
   const {architecture:a,orientation}=await run();
   const member=a.provenance.members[0];
   assert.equal(a.provenance.territorySignature,geometry.signature,key);
   assert.equal(member.territory,t.id,key);
   assert.equal(member.allocatedPercent,20,key);
   assert.equal(member.sourceCount,orientation.components.length,key);
   assert.ok(a.provenance.heightRegions.every(h=>h.excessAreaFeet2<.001),key);
   const shape=new api.CrossSection(t.contours,'NonZero'),projection=projectMesh(api,a.architecture,[0,0]);
   const gap=shape.subtract(projection),outside=projection.subtract(shape);
   try{
    assert.ok(gap.area()<.01&&outside.area()<.001,key+' gap '+gap.area()+' outside '+outside.area());
   }finally{[outside,gap,projection,shape].forEach(item=>item.delete());}
   if(id===undulating){
    assert.ok(member.office.letterOutside<.001,key);
    if(member.office.studies.some(study=>study.heading!==0))rotated++;
   }
   generated++;
  }
  assert.deepEqual(saved.territoryByZone[z.id].results.geometry.territories,geometry.territories);
  assert.deepEqual(saved.assignments[z.id].shares,state.assignments[z.id].shares);
  console.log('PASS geometry-informed',zone.name,seed);
 }
 assert.deepEqual([generated,blocked,rotated],[56,4,10]);
}
async function independentRegionControls(api,state){
 const s=structuredClone(state),zone=s.site.zones[0];
 const draft=s.generation.zones[JSON.stringify([s.site.fingerprint,zone.id])];
 const controls={...T.compositionControls(T.hallControls(undefined,true)),seed:2041,clustering:100};
 const geometry=T.generateTerritories(api,s.site,zone,s.assignments[zone.id],controls,'geometry',registry);
 s.territoryByZone[zone.id]={controls,results:{geometry}};
 for(const [id,areaTarget] of [['open-hall-workspace',98],[tiers[1],382],[tiers[0],184]]){
  draft.letterTargets={[id]:areaTarget};
  const reopened=model.loadState(JSON.stringify(s)),current=reopened.site.zones[0];
  const territory=geometry.territories.find(t=>t.typology===id);
  const input={state:reopened,zone:current,rules:null,territoryId:territory.id,id};
  const before=JSON.stringify(reopened);
  const preview=await previewRegionDensity(input,registry);
  assert.ok(preview.counts.length>1&&!preview.counts.includes(areaTarget));
  const target=preview.counts.find(count=>count!==preview.placed);
  const manual=await generateSingleFlatDeep(reopened,registry,current,null,territory.id,id,target);
  const member=manual.architecture.provenance.members[0];
  assert.equal(member.sourceCount,target);
  assert.deepEqual(member.letterCounts,preview.counts);
  assert.equal(manual.architecture.provenance.territorySignature,geometry.signature);
  assert.ok(member.office.checks.every(c=>c.passed)&&member.office.letterOutside<.001);
  const automatic=await previewRegionDensity({...input,target:null},registry);
  assert.deepEqual(automatic.counts,preview.counts);
  assert.equal(JSON.stringify(reopened),before);
  console.log('PASS region controls',id,areaTarget,preview.placed,target,automatic.placed);
 }
}

function scopedWorkspaceCounts(){
 const s=siteStudy(),site=s.site;
 for(const id of ids){
  const z=site.zones.find(zone=>zone.id===id),t={id:z.id+':geometry:'+id,typology:id,contours:[z.polygon]};
  const draft=s.generation.zones[JSON.stringify([site.fingerprint,z.id])];
  const read=(state,seed,region=t)=>model.workspaceRegionChoice(state,z,region,seed);
  // An older study has one saved entry. Do not discard it when editing another seed.
  const legacyKey=JSON.stringify([z.id,id,'native']);
  s.regionLetterTargets??={};
  s.regionLetterTargets[legacyKey]={scope:JSON.stringify([site.fingerprint,site.revision,t.id,2041,t.contours]),target:89};
  assert.equal(read(s,2041).target,89);
  Object.assign(s,read(s,2042).change(108));
  assert.equal(read(s,2041).target,89);
  Object.assign(s,read(s,2041).change(110));
  assert.equal(s.regionLetterTargets[legacyKey],undefined);
  const other={...t,contours:[rectangle(2,2,9,9)]};
  Object.assign(s,read(s,2041,other).change(null));
  const reopened=model.loadState(JSON.stringify({settings:s}));
  assert.equal(read(reopened,2041).target,110);
  assert.equal(read(reopened,2042).target,108);
  assert.equal(read(reopened,2041,other).target,null);
  assert.equal(read(reopened,2043).target,undefined);
  Object.assign(reopened,read(reopened,2041).change(undefined));
  assert.equal(read(reopened,2041).target,undefined);
  assert.equal(read(reopened,2042).target,108);
  assert.equal(read(reopened,2041,other).target,null);
  if(id==='flat-deep-plan-plate')draft.flatDeepMode='adaptive';
  else draft.officeModes[id]='adaptive';
  assert.equal(read(s,2041).target,undefined);
 }
 console.log('PASS saved region choices for all five Workspaces across seeds, contours, mode changes and legacy settings');
}

async function savedWorkspaceCounts(api,state){
 const hall='open-hall-workspace',flat='flat-deep-plan-plate',edge='void-edge-workspace';
 const order=[hall,flat,edge,...tiers],u=tiers[1];
 const s=structuredClone(state),site=s.site;
 const controls={...T.compositionControls(T.hallControls(undefined,true)),seed:2045,clustering:100};
 const cases=[
  {index:0,id:u,mix:[30,25,20,15,10],target:178},
  {index:1,id:flat,mix:[10,15,25,20,30],target:190}
 ];
 for(const {index,mix,target,id} of cases){
  const z=site.zones[index],a=s.assignments[z.id];
  order.forEach((key,i)=>a.shares[key]=mix[i]);
  const geometry=T.generateTerritories(api,site,z,a,controls,'geometry',registry);
  s.territoryByZone[z.id]={controls,results:{geometry}};
  const t=geometry.territories.find(t=>t.typology===id);
  const choice=()=>model.workspaceRegionChoice(s,z,t,geometry.seed);
  Object.assign(s,choice().change(target));
  const other=geometry.territories.find(t=>t.typology===hall);
  Object.assign(s,model.workspaceRegionChoice(s,z,other,geometry.seed).change(null));
  s.generation.zones[JSON.stringify([site.fingerprint,z.id])].letterTargets={[hall]:98};
  assert.equal(choice().target,target);
  assert.equal(model.workspaceRegionChoice(s,z,t,2046).target,undefined);
  assert.equal(model.workspaceRegionChoice(s,z,{...t,contours:[]},geometry.seed).target,undefined);
 }
 const saved=model.loadState(JSON.stringify({settings:s}));
 const before=JSON.stringify(saved);
 for(const {index,id,target} of cases){
  const z=saved.site.zones[index],plan=saved.territoryByZone[z.id].results.geometry;
  const t=plan.territories.find(t=>t.typology===id),other=plan.territories.find(t=>t.typology===hall);
  assert.equal(model.workspaceRegionChoice(saved,z,t,plan.seed).target,target);
  assert.equal(model.workspaceRegionChoice(saved,z,other,plan.seed).target,null);
  const build=n=>generateSingleFlatDeep(saved,registry,z,null,t.id,id,n);
  const record=await build(),explicit=await build(target);
  assert.equal(record.architecture.geometryHash,explicit.architecture.geometryHash);
  assert.equal(record.orientation.geometryHash,explicit.orientation.geometryHash);
  const member=record.architecture.provenance.members[0];
  assert.equal(member.letterTarget,target);
  assert.equal(member.allocatedPercent,t.requestedPercent);
  const auto=(await build(null)).architecture.provenance.members[0];
  if(id===u){
   assert.deepEqual(auto.letterCounts,[178,210]);
   assert.equal(member.sourceCount,178);
   assert.equal(member.office.studies[0].heading,auto.office.studies[0].heading);
   assert.ok(member.office.checks.every(c=>c.passed));
  }else{
   let prior=auto.sourceCount;
   for(const n of [165,175,179,180,181,185,190,200,210,220,230]){
    const placed=(await build(n)).architecture.provenance.members[0];
    assert.ok(placed.sourceCount>=prior,'Flat-Deep count decreased at '+n);
    assert.ok(placed.boundary.checks.every(c=>c.passed));
    prior=placed.sourceCount;
   }
  }
  assert.equal(JSON.stringify(saved),before);
  Object.assign(s,model.workspaceRegionChoice(s,z,t,plan.seed).change(undefined));
  assert.equal(model.workspaceRegionChoice(s,z,t,plan.seed).target,undefined);
  console.log('PASS saved regional choices, automatic reset and fixed survey',id,target,member.sourceCount);
 }
}

async function independentUnequal(api,state){
 const hall='open-hall-workspace',[cascade,undulating]=tiers;
 const order=[hall,'flat-deep-plan-plate','void-edge-workspace',cascade,undulating];
 for(const [index,seed,id,share] of [[0,2044,hall,30],[0,2041,cascade,15],[0,2042,cascade,15],
  [1,2043,cascade,15],[0,2045,undulating,10],[0,2045,undulating,30],[1,2045,undulating,10]]){
  const s=structuredClone(state),z=s.site.zones[index],a=s.assignments[z.id];
  const mix=id===undulating&&share===30?[10,15,25,20,30]:[30,25,20,15,10];
  order.forEach((key,i)=>a.shares[key]=mix[i]);
  const controls={...T.compositionControls(T.hallControls(undefined,true)),seed,clustering:100};
  const geometry=T.generateTerritories(api,s.site,z,a,controls,'geometry',registry);
  s.territoryByZone[z.id]={controls,results:{geometry}};
  const t=geometry.territories.find(t=>t.typology===id);
  const reopened=model.loadState(JSON.stringify(s)),current=reopened.site.zones[index];
  const {architecture:built}=await generateSingleFlatDeep(reopened,registry,current,null,t.id,id);
  const member=built.provenance.members[0];
  assert.equal(member.allocatedPercent,share);
  assert.ok(member.office.checks.every(c=>c.passed)&&member.office.letterOutside<.001);
  assert.ok(built.provenance.heightRegions.every(h=>h.excessAreaFeet2<.001));
  const survey=new api.CrossSection(t.contours,'NonZero'),mesh=projectMesh(api,built.architecture,[0,0]);
  const gap=survey.subtract(mesh),spill=mesh.subtract(survey);
  try{assert.ok(gap.area()<.01&&spill.area()<.001,seed+' '+id+' '+gap.area()+' '+spill.area());}
  finally{[spill,gap,mesh,survey].forEach(item=>item.delete());}
  assert.deepEqual(reopened.assignments[z.id].shares,a.shares);
  assert.deepEqual(reopened.territoryByZone[z.id].results.geometry.territories,geometry.territories);
  console.log('PASS unequal',z.name,seed,id,share,member.sourceCount);
 }
}

async function miamiPlacement(api,state){
 const edge='void-edge-workspace',hall='open-hall-workspace',flat='flat-deep-plan-plate';
 for(const [zoneIndex,seed,clustering,mode,soloIds] of [
  [0,2044,65,'boundary',ids],
  [0,2044,65,'native-undulating',[tiers[1]]],
  [1,2041,100,'boundary-edge',[edge]],
  [1,2041,100,'adaptive-edge',[edge]],
  [0,2041,73,'native',ids],
  [1,2041,100,'adaptive',ids],
 ]){
  const s=structuredClone(state),site=s.site,zone=site.zones[zoneIndex];
  site.zones.forEach(z=>{z.enabled=z===zone;});
  const draft=s.generation.zones[JSON.stringify([site.fingerprint,zone.id])];
  if(mode==='native-undulating')draft.officeModes[tiers[1]]='native';
  if(mode.endsWith('-edge'))draft.officeModes[edge]=mode.split('-')[0];
  if(mode==='native'||mode==='adaptive'){
   for(const id of ids)if(id!==flat)draft.officeModes[id]=mode;
   draft.flatDeepMode=mode;
  }
  const controls={...T.compositionControls(T.hallControls(undefined,model.officePlacement(draft,hall)==='boundary')),seed,clustering};
  const assignment=s.assignments[zone.id];
  const initial=T.generateTerritories(api,site,zone,assignment,controls,'area',registry);
  const geometry=T.generateTerritories(api,site,zone,assignment,controls,'geometry',registry);
  s.territoryByZone[zone.id]={controls,results:{area:initial,geometry}};
  const prepared=await prepareTerritoryComparison(s,registry,zone,()=>null);
  const plan=prepared.results.area;
  assert.deepEqual(prepared.results.geometry.territories,geometry.territories);
  if(seed===2044)assert.notEqual(initial.signature,plan.signature);
  if(mode==='boundary'){
   const legacy=await generateSingleFlatDeep(s,registry,zone,null,initial.territories.find(t=>t.typology===hall).id,hall);
   assert.equal(legacy.fittedArea.results.area.signature,plan.signature);
   assert.equal(legacy.architecture.provenance.territorySignature,plan.signature);
  }
  const options=plan.workspaceFit.density;
  if(mode==='boundary-edge')assert.deepEqual(options[edge].counts,[28,84,140,196]);
  if(mode==='adaptive-edge'){
   assert.equal(options[edge].placed,84);
   assert.deepEqual(options[edge].counts,[56,112,168]);
  }
  if(mode==='native'){
   // The refitted parcel can seat a second formation without changing Auto.
   assert.equal(options[tiers[0]].placed,160);
   assert.deepEqual(options[tiers[0]].counts,[160,320]);
   assert.deepEqual(options[tiers[1]].counts,[109]);
   assert.ok(options[flat].counts.at(-1)>100);
  }
  s.territoryByZone[zone.id]=prepared;
  const restored=model.loadState(JSON.stringify(s)),z=restored.site.zones[zoneIndex];
  const batch=await generateContinuousSite(restored,registry,()=>null,()=>{});
  const {architecture:a,orientation:o}=batch.records[0];
  assert.equal(a.provenance.territorySignature,plan.signature);
  assert.ok(a.provenance.members.every(m=>m.allocatedPercent===20&&m.outsideFeet2<.001));
  assert.ok(a.validation.protectedArea<.01&&a.validation.outsideArea<.01);
  if(mode==='native-undulating'){
   const u=a.provenance.members.find(m=>m.typology===tiers[1]);
   assert.deepEqual(u.office.studies.map(p=>[p.width,p.depth,p.height]),[[60,60,20]]);
  }
  let offset=0;
  for(const m of a.provenance.members){
   const letters=o.components.slice(offset,offset+m.sourceCount);
   offset+=m.sourceCount;
   if(!soloIds.includes(m.typology))continue;
   const solo=await generateSingleFlatDeep(restored,registry,z,null,m.territory,m.typology);
   assert.equal(solo.architecture.provenance.territorySignature,plan.signature);
   assert.equal(solo.fittedArea.results.geometry.signature,geometry.signature);
   assert.deepEqual(solo.orientation.components.map(p=>p.mesh),letters.map(p=>p.mesh));
   assert.deepEqual(solo.architecture.planLayers,a.planLayers.filter(p=>p.typology===m.typology));
  }
  if(mode==='native'){
   const id=tiers[0];
   draft.letterTargets={[id]:320};
   const manual=model.loadState(JSON.stringify(s));
   const selected=plan.territories.find(t=>t.typology===id);
   const solo=await generateSingleFlatDeep(manual,registry,manual.site.zones[zoneIndex],null,selected.id,id);
   assert.equal(solo.fittedArea.results.area.signature,plan.signature);
   assert.equal(solo.architecture.provenance.members[0].sourceCount,320);
   assert.equal(solo.architecture.provenance.members[0].office.studies.length,2);
  }
  console.log('PASS comparison and independent generation',mode,seed,zone.name);
 }
}
async function miamiWorkspaceChecks(api){
 const {parseProject}=require('../src/components/siteDevelopment/projectStore');
 const project=parseProject(JSON.stringify(require('../src/components/siteDevelopment/miamiClusterLayout.json')));
 project.coordinates.unitAssumption='confirmed';
 const site=await model.importSite(JSON.stringify(project),'file');
 const s=model.withImportedSite(model.initialState(),site);s.generation={method:'typology-area',zones:{}};
 for(const z of site.zones){
  const a=s.assignments[z.id];a.shares['linear-edge-gallery']=0;
  ids.forEach(k=>a.shares[k]=20);
  s.generation.zones[JSON.stringify([site.fingerprint,z.id])]={
   officeModes:{'open-hall-workspace':'boundary',[tiers[0]]:'boundary',[tiers[1]]:'boundary'},flatDeepMode:'proportional',
  };
 }
 const south=site.zones[1];
 s.territoryByZone[south.id]={controls:{...T.compositionControls(T.hallControls(undefined,true)),clustering:51},results:{}};
 if(process.argv.includes('--miami-controls'))await miamiControls(api,s);
 if(process.argv.includes('--miami-independent'))await independentPlacement(api,s);
 if(process.argv.includes('--miami-geometry'))await independentGeometry(api,s);
 if(process.argv.includes('--miami-placement'))await miamiPlacement(api,s);
 if(process.argv.includes('--miami-unequal')){
  await independentUnequal(api,s);
  await independentRegionControls(api,s);
  await savedWorkspaceCounts(api,s);
 }
 const outputs=await generateContinuousSite(s,registry,()=>null,()=>{});
 checkMiamiCoverage(api,site,outputs,2041);
 checkSavedAreas(api,s,outputs);
 for (const {architecture:a,orientation:o} of outputs.records){
  assert.equal(o.parameters.seed,2041);
  assert.ok(a.validation.outsideArea<.01&&a.validation.protectedArea<.01);
  // Verify the final combined mesh at each layer, independent of the plan overlay.
  const {positions:v,indices:ix}=a.architecture;
  const test=(x,y,z)=>{let hits=0;
    for(let j=0;j<ix.length;j+=3){
      const A=3*ix[j],B=3*ix[j+1],C=3*ix[j+2];const dx=v[B]-v[A],dy=v[B+2]-v[A+2],ex=v[C]-v[A],ey=v[C+2]-v[A+2],det=dx*ey-dy*ex;
      if(Math.abs(det)<1e-10)continue;
      const u=((x-v[A])*ey-(y-v[A+2])*ex)/det,w=((y-v[A+2])*dx-(x-v[A])*dy)/det;
      if(u>=0&&w>=0&&u+w<=1&&v[A+1]+u*(v[B+1]-v[A+1])+w*(v[C+1]-v[A+1])>z)hits++;
    }
    return hits%2===1;
  };
  for(const id of tiers){
   const m=a.provenance.members.find(m=>m.typology===id);
   assert.equal(m.office.seed,2041);
   assert.ok(m.office.checks.every(c=>c.passed)&&m.office.letterOutside<.001&&m.outsideFeet2<.001);
   assert.ok(Math.abs(m.territoryAreaFeet2-m.footprintAreaFeet2)<.001);
   const layers=a.planLayers.filter(l=>l.typology===id);
   assert.ok(layers.filter(l=>l.name.includes('-wall-')).length>30);
   if(id===tiers[0]){
    const pairs=m.office.checks.filter(c=>c.id==='V rails and connector').length;
    assert.ok(pairs>1);
    assert.ok(checkCascadedLengths(layers,m.office.checks)>=pairs*2);
   }
   else{
    assert.ok(layers.filter(l=>l.name.includes('-grid-column-')).length>=40);
    assert.ok(layers.filter(l=>l.name.includes('-cut-plate-')).length>=19);
   }
   for(const layer of layers){
    const sec=new api.CrossSection(layer.contours,'NonZero'),inner=sec.offset(-.006);
    const q=inner.toPolygons()[0]?.[0];
    inner.delete();sec.delete();
    assert.ok(q&&test(q[0]+.0001,q[1]+.0002,layer.top-.05),o.zoneId+' missing '+layer.name);
   }
   console.log('PASS Miami 2041',o.zoneId,id,layers.length,'solid probes');
  }
 }
 if(process.argv.includes('--miami-seeds')||process.argv.includes('--miami-allocations')){
  for(const seed of [2042,2043,2044,2045,2046]){
   for(const z of site.zones){
    const controls={...outputs.territoryByZone[z.id].controls,seed};
    s.territoryByZone[z.id]={controls,results:{}};
   }
   const batch=await generateContinuousSite(s,registry,()=>null,()=>{});
   checkMiamiCoverage(api,site,batch,seed);
   checkSavedAreas(api,s,batch);
  }
 }
 // The former point-connected return must be covered while Flat-Deep keeps
 // its full share as a single span with an exact half-area mezzanine.
 const id='flat-deep-plan-plate';
 for(const seed of [2042,2043]){
  const controls={...s.territoryByZone[south.id].controls,seed};
  const area=T.generateTerritories(api,site,south,s.assignments[south.id],controls,'area',registry);
  const territory=area.territories.find(t=>t.typology===id);
  s.territoryByZone[south.id]={controls,results:{area}};
  const {architecture,orientation}=await generateSingleFlatDeep(s,registry,south,null,territory.id,id);
  const member=architecture.provenance.members.find(m=>m.typology===id);
  const {components,checks,letterOutside,arrangement}=member.boundary;
  assert.equal(orientation.parameters.seed,seed);
  assert.equal(components.length,1);
  assert.ok(Math.abs(territory.area-components[0].groundArea)<.001);
  assert.ok(Math.abs(components[0].mezzanineArea-components[0].groundArea/2)<.001);
  assert.ok(components[0].pierCount>0&&components[0].panels>0);
  assert.ok(member.outsideFeet2<.001&&letterOutside<.001);
  assert.ok(checks.every(c=>c.passed)&&new Set(checks.map(c=>c.id)).size===20);
  const replay=buildBoundaryFromLetters(api,JSON.parse(JSON.stringify(arrangement)),[0,0],0);
  try{assert.deepEqual(replay.settings,components);}finally{replay.solid.delete();}
  console.log('PASS Miami',seed,'Southern perimeter full Flat-Deep span and saved L replay');
 }
 if(process.argv.includes('--miami-allocations')){
  const order=['open-hall-workspace',id,'void-edge-workspace',...tiers];
  for(const shares of [[20,20,20,20,20],[30,25,20,15,10],[10,15,25,20,30]]){
   for(const clustering of [undefined,0,50,100]){
    if(clustering===undefined&&shares[0]===20)continue; // Already covered above.
    for(let seed=2041;seed<=2046;seed++){
     for(const z of site.zones){
      order.forEach((key,i)=>s.assignments[z.id].shares[key]=shares[i]);
      const controls={...outputs.territoryByZone[z.id].controls,seed,clustering:clustering??(z===south?51:65)};
      const area=T.generateTerritories(api,site,z,s.assignments[z.id],controls,'area',registry);
      s.territoryByZone[z.id]={controls,results:{area}};
     }
     const batch=await generateContinuousSite(s,registry,()=>null,()=>{});
     for(const z of site.zones){
      const stored=batch.territoryByZone[z.id];
      assert.deepEqual(stored.controls,s.territoryByZone[z.id].controls);
      assert.ok(T.currentTerritoryResult(site,z,s.assignments[z.id],stored.controls,stored.results.area));
     }
     checkMiamiCoverage(api,site,batch,seed,s.assignments);
     checkSavedAreas(api,s,batch);
    }
   }
  }
 }
}
function siteStudy(){
 const s=model.initialState(),zones=[];
 s.site={name:'Test',revision:'1',fingerprint:'workspace-site',coordinates:{elevationDatum:0,unitAssumption:'confirmed'},
   zones,exclusions:[],reservedAreas:[],corridors:[],protectionMetadataComplete:true};
 s.generation={method:'typology-area',zones:{}};
 for(const [index,id] of ids.entries()){
  const {width,depth,height}=WORKSPACE_DEFAULT_FIELDS[id];
  const x=200*index,w=width+18,d=depth+12;
  zones.push({id,name:id,enabled:true,polygon:rectangle(x,0,w,d),holes:[rectangle(x+1,2,4,6)],areaFeet2:w*d-24,inputParameters:{maxHeightFeet:height,setbackFeet:1}});
  const a=s.assignments[id]=model.newAssignment();
  a.shares['linear-edge-gallery']=0;a.shares[id]=100;
  s.generation.zones[JSON.stringify([s.site.fingerprint,id])]={officeModes:{[id]:'native'}};
 }
 return s;
}
function heightRules(site,id){
 const z=site.zones.find(zone=>zone.id===id);
 return {regions:[{id:'cap',role:'height',heightFeet:z.inputParameters.maxHeightFeet,polygon:z.polygon}]};
}
async function run(){
 for(const id of tiers){
  // A current Polygon study can predate the seeded contour fitter.
  const legacy={officeModes:{'void-edge-workspace':'native'}};
  assert.equal(model.siteOfficePlacement(legacy,id),'packed');
  for(const mode of ['packed','uniform','native','adaptive','boundary']){
   const draft={officeModes:{[id]:mode}};
   assert.equal(model.siteOfficePlacement(draft,id),mode);
  }
 }
 scopedWorkspaceCounts();
 const api=await require('manifold-3d/manifold.js').default();api.setup();T.geometryKernel=async()=>api;
 if(process.argv.includes('--matrix'))fieldMatrix(api);
 siteLimits(api);
 flatBoundaryChecks(api);
 cascadedTravelChecks(api);
 steppedBoundaryChecks(api);
 await miamiWorkspaceChecks(api);
 const s=siteStudy();
 const older=model.initialState();older.assignments.z=model.newAssignment();
 for(const id of tiers){
  delete older.assignments.z.shares[id];delete older.assignments.z.variants[id];delete older.profiles[id];
 }
 assert.deepEqual(model.loadState(JSON.stringify(older)).assignments.z,model.newAssignment());
 for(const id of ids){
  const entry=registry.items.find(item=>item.id===id);
  assert.equal(entry.variants[0],s.assignments[id].variants[id]);
  for(const stage of [entry.A,entry.B]){
   assert.equal(stage.statements.length,10);
   assert.equal(stage.parameters.version,workspaceRulesetIds(id).version);
   for(const binding of stage.bindings){
    const content=fs.readFileSync(binding.sourceFile,'utf8').replaceAll('\r\n','\n');
    assert.equal(crypto.createHash('sha256').update(content).digest('hex'),binding.sha256,binding.sourceFile);
   }
  }
 }
 const batch=await generateContinuousSite(s,registry,heightRules,()=>{});
 assert.equal(batch.records.length,5);
 for(const {architecture:a,orientation:o} of batch.records){
  const m=a.provenance.members[0],id=m.typology,field=WORKSPACE_DEFAULT_FIELDS[id];
  assert.ok(a.validation.outsideArea<.001&&a.validation.protectedArea<.001&&a.validation.heightAboveDatum<=field.height+.001);
  assert.ok(a.architecture.indices.length>0&&o.components.length===m.sourceCount);
  if(m.office){
   assert.ok(m.office.letterOutside<.001&&m.office.checks.every(c=>c.passed));
   const ref=planWorkspaceField(id,field,2041);
   assert.deepEqual(o.components.map(l=>[l.letter,l.nominalSizeFeet]),ref.placements.map(g=>[g.letter,g.scale]));
  }else{
   assert.equal(m.nativeField.rulesets.architecturalGeneration.overall,'pass');
   assert.equal(m.nativeField.rulesets.letterArrangement.overall,'pass');
  }
  console.log('PASS',id,m.sourceCount,'guides, containment and protected area');
 }
 for(const id of tiers){
  const zone=s.site.zones.find(z=>z.id===id);
  const single=await generateSingleFlatDeep(s,registry,zone,heightRules(s.site,id),undefined,id);
  assert.equal(single.architecture.geometryHash,batch.records.find(r=>r.architecture.zoneId===id).architecture.geometryHash);
  const small=api.CrossSection.square([19,19],true);
  try{assert.throws(()=>formOffice(api,id,'native',small,[0,0],0,[],60,0),/No complete Workspace/);}finally{small.delete();}
 }
 console.log('PASS independent generation, repeatability, infeasible-field rejection and older allocations');
 // Mixed allocations use the actual Polygon placement defaults, including boundary Open Hall.
 const mixed=siteStudy(),z=mixed.site.zones[0];
 mixed.site.zones=[z];
 z.polygon=rectangle(0,0,450,100);
 z.holes=[rectangle(4,5,5,4)];
 z.areaFeet2=44980;
 z.inputParameters={maxHeightFeet:40,setbackFeet:1};
 mixed.generation.zones={};
 for(const id of ids)mixed.assignments[z.id].shares[id]=20;
 const controls=T.compositionControls();
 controls.clustering=100;
 controls.areaCutAngle=0;
 mixed.territoryByZone[z.id]={controls,results:{}};
 const {architecture}= (await generateContinuousSite(mixed,registry,heightRules,()=>{})).records[0];
 assert.deepEqual(new Set(architecture.provenance.members.map(m=>m.typology)),new Set(ids));
 assert.ok(architecture.validation.outsideArea<.001&&architecture.validation.protectedArea<.001);
 assert.ok(architecture.validation.heightAboveDatum<=40.001);
 for(const m of architecture.provenance.members)assert.ok(m.outsideFeet2<.001);
 console.log('PASS mixed allocations, protected hole, setback and local height cap');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
