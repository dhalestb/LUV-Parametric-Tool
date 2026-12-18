const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('./ts-test-register.cjs');
const root='../src/components/polygonExperiment/';
const {formTerritory}=require(root+'continuousFormation.ts'),{studyFor}=require(root+'allocatedDesign.ts');
const territory=require(root+'territories.ts'),{siteHeightBands}=require(root+'compositionHeights.ts');
const registry=require(root+'polygonRegistry.ts').default;
async function main(){
 const api=await require('manifold-3d/manifold.js').default();api.setup();territory.geometryKernel=async()=>api;
 global.fetch=async url=>new Response(fs.readFileSync(path.join(__dirname,'../public',new URL(url,'http://localhost').pathname)));
 const original=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).settings;
 for(const share of [25,100])for(const zone of original.site.zones){
  const input=structuredClone(original),assignment=input.assignments[zone.id];
  Object.keys(assignment.shares).forEach(k=>assignment.shares[k]=0);
  assignment.shares['room-within-volume']=share;assignment.shares['vertical-walls']=100-share;
  const controls=territory.compositionControls(input.territoryByZone[zone.id].controls);
  const plan=territory.generateTerritories(api,input.site,zone,assignment,controls,'area',registry);
  const allocated=plan.territories.find(t=>t.typology==='room-within-volume'),origin=allocated.label;
  const local=rings=>rings.map(r=>r.map(([x,y])=>[x-origin[0],y-origin[1]]));
  const owned=[],own=s=>(owned.push(s),s);
  try{
   const ground=own(new api.CrossSection(local(allocated.contours),'NonZero'));
   const permitted=own(new api.CrossSection(local(plan.permitted),'NonZero'));
   const env=siteHeightBands(api,input.site,zone,null,permitted,origin,own);
   const bands=env.bands.filter(b=>own(b.section.intersect(ground)).area()>1e-6);
   const result=formTerritory(api,ground,origin,env.base,registry.items.find(r=>r.id==='room-within-volume'),await studyFor('room-within-volume'),[0,0],controls.clustering,env.zoneCap,bands,undefined,plan.seed);
   own(result.solid);
   const solid=mesh=>{const coordinates=[origin[0],env.base,origin[1]],raw=new api.Mesh({numProp:3,vertProperties:Float32Array.from(mesh.positions,(_,i)=>mesh.positions[3*Math.floor(i/3)+[0,2,1][i%3]]-coordinates[[0,2,1][i%3]]),triVerts:Uint32Array.from(mesh.indices,(_,i)=>mesh.indices[3*Math.floor(i/3)+[0,2,1][i%3]])});raw.merge();const body=own(new api.Manifold(raw));assert.equal(body.status(),'NoError');return body;};
   const rooms=result.parts.filter(p=>p.id.endsWith('polygonal enclosure')),planks=result.parts.filter(p=>p.id.includes('letter-edge plank'));
   const walls=result.parts.filter(p=>p.id.includes('/full-')).map(p=>({...p,body:solid(p.mesh)}));
   const letters=new Map(result.letters.map(l=>[l.id,l]));
   assert.ok(rooms.length>0);
   for(const room of rooms){
    assert.equal(room.sources.map(id=>letters.get(id).letter).join(''),'LLV');
    const body=solid(room.mesh),bounds=body.boundingBox();
    assert.ok(bounds.min[2]>=3.5,'The room is suspended above the base');
    const slice=own(own(body.slice(bounds.max[2]-.6)).simplify(.002));
    assert.ok(slice.toPolygons().every(r=>r.length<=4),'Room walls are four planes, not sampled radial contours');
    assert.ok(walls.every(w=>own(body.intersect(w.body)).volume()<.001),'The room clears every perimeter wall');
    const supports=planks.filter(p=>p.sources.includes(room.sources[0]));assert.equal(supports.length,2);
    assert.notEqual(supports[0].sources[0],supports[1].sources[0]);
    for(const p of supports){
     const support=solid(p.mesh);
     assert.ok(own(support.intersect(body)).volume()>.005,'A plank reaches the room floor');
     const matches=walls.filter(w=>w.sources.includes(p.sources[0]));
     assert.ok(matches.some(w=>own(support.intersect(w.body)).volume()>.005),'A plank reaches its source-letter wall');
    }
   }
   for(const band of bands){const high=own(own(result.solid.intersect(own(band.section.extrude(result.height+1)))).trimByPlane([0,0,1],band.cap+.0001));assert.ok(high.volume()<.001);}
   assert.ok(result.outside<.01&&result.missing<.01);
   const bodies=result.solid.decompose().map(own).filter(s=>s.volume()>.001);
   const pieces=ground.decompose().map(own).filter(p=>p.area()>.001);
   assert.equal(bodies.length,pieces.length,'One supported assembly per connected territory piece');
   for(const body of bodies){
    assert.ok(body.boundingBox().min[2]<.001,'No detached floating wall or plank');
    const projection=own(body.project());
    assert.equal(pieces.filter(p=>own(projection.intersect(p)).area()>.01).length,1);
   }
   console.log('PASS',share,zone.id,{rooms:rooms.length,planks:planks.length,outside:result.outside,height:result.height});
   if(process.argv[3])fs.writeFileSync(path.join(process.argv[3],'room-'+share+'-'+zone.id+'.json'),JSON.stringify({parts:result.parts,letters:result.letters}));
  }finally{owned.reverse().forEach(s=>s.delete());}
 }
 const {generateContinuousSite}=require(root+'continuousDesign.ts');
 const result=await generateContinuousSite(original,registry,()=>null,s=>console.log(s));
 for(const record of result.records){
  const parts=record.architecture.components;
  const piers=parts.filter(p=>p.id.includes('corner L pier'));
  if(parts.some(p=>p.id.startsWith('inserted-plate/')))assert.ok(piers.length>=4);
  console.log('PASS mixed',record.architecture.zoneId,record.architecture.validation,'piers',piers.length);
  if(process.argv[3])fs.writeFileSync(path.join(process.argv[3],'mixed-'+record.architecture.zoneId+'.json'),JSON.stringify({parts,letters:record.orientation.components}));
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
