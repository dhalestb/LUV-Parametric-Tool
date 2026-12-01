const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('./ts-test-register.cjs');
const root='../src/components/polygonExperiment/';
const {formTerritory}=require(root+'continuousFormation.ts'),{studyFor}=require(root+'allocatedDesign.ts');
const territory=require(root+'territories.ts'),{siteHeightBands}=require(root+'compositionHeights.ts');
const registry=require(root+'polygonRegistry.ts').default;
async function main(){
 const api=await require('manifold-3d/manifold.js').default();api.setup();territory.geometryKernel=async()=>api;
 global.fetch=async url=>new Response(fs.readFileSync(path.join(__dirname,'../public',new URL(url,'http://localhost').pathname)));
 const original=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).settings,rows=[];
 const output=process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:undefined;
 for(const share of (process.argv.includes('--mixed-only')?[]:[25,100]))for(const zone of original.site.zones){
  const input=structuredClone(original),assignment=input.assignments[zone.id];
  Object.keys(assignment.shares).forEach(k=>assignment.shares[k]=0);
  assignment.shares['void-field']=share;assignment.shares['vertical-walls']=100-share;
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
   const result=formTerritory(api,ground,origin,env.base,registry.items.find(r=>r.id==='void-field'),await studyFor('void-field'),[0,0],controls.clustering,env.zoneCap,bands,undefined,plan.seed);
   own(result.solid);const report=result.voidField;
   const solid=mesh=>{
    const raw=new api.Mesh({numProp:3,vertProperties:Float32Array.from(mesh.positions,(_,i)=>mesh.positions[3*Math.floor(i/3)+[0,2,1][i%3]]-[origin[0],origin[1],env.base][i%3]),triVerts:Uint32Array.from(mesh.indices,(_,i)=>mesh.indices[3*Math.floor(i/3)+[0,2,1][i%3]])});
    raw.merge();const body=own(new api.Manifold(raw));assert.equal(body.status(),'NoError');return body;
   };
   // Measure the exported mesh, independently of the builder's local solids.
   const exported=own(api.Manifold.union(result.parts.map(p=>solid(p.mesh))));
   let deckChecks=0,wallChecks=0,jointChecks=0;
   for(const a of report.atriums){
    const cut=solid(a.cutter);
    assert.ok(own(exported.intersect(cut)).volume()<1e-5,'Full-height atrium is unobstructed');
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
   assert.ok(report.atriums.length>=2&&report.walls.some(w=>Math.abs(w.tiltDegrees)>5));
   for(const wall of report.walls){
    const part=result.parts.find(p=>p.id==='void-field/'+wall.id),body=solid(part.mesh);
    const b=body.boundingBox(),low=.2,high=b.max[2]-.2;
    const a=own(body.slice(low)),z=own(body.slice(high));
    const translated=own(a.translate([(high-low)*wall.normal[0]/wall.normal[2],(high-low)*wall.normal[1]/wall.normal[2]]));
    assert.ok(own(translated.subtract(z)).area()+own(z.subtract(translated)).area()<.005,'Wall follows its transformed source normal');wallChecks++;
    assert.ok(Math.abs(wall.tiltDegrees)<=10);
   }
   for(const joint of report.joints){
    const body=solid(result.parts.find(p=>p.id==='void-field/'+joint.id).mesh);
    for(const source of joint.sources){
     const wall=solid(result.parts.find(p=>p.id==='void-field/'+report.walls.find(w=>w.source===source).id).mesh);
     assert.ok(own(wall.intersect(body)).volume()>.001,'Clean joint touches both source walls');jointChecks++;
    }
   }
   for(const band of bands){const high=own(own(exported.intersect(own(band.section.extrude(result.height+1)))).trimByPlane([0,0,1],band.cap+.0001));assert.ok(high.volume()<.001);}
   assert.ok(result.outside<.01&&result.missing<.01);
   const bodies=exported.decompose().map(own).filter(s=>s.volume()>.001);
   assert.ok(bodies.every(s=>s.boundingBox().min[2]<.001),'No floating architectural bodies: '+JSON.stringify(bodies.map(s=>({volume:s.volume(),min:s.boundingBox().min[2]}))));
   const row={share,zone:zone.id,letters:result.letters.length,atriums:report.atriums.length,wallChecks,deckChecks,jointChecks,joints:report.joints.length,height:result.height,footprint:result.footprintArea,outside:result.outside};rows.push(row);console.log('PASS',row);
   if(output)fs.writeFileSync(path.join(output,'void-'+share+'-'+zone.id+'.json'),JSON.stringify({parts:result.parts,letters:result.letters,report}));
  }finally{owned.reverse().forEach(s=>s.delete());}
 }
 if(process.argv.includes('--mixed-only')){
  for(const zone of original.site.zones){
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
