// Run with an optional exported polygon-architecture-experiment.json.
// The export stays local. With no argument, exercise the bundled Miami polygons.
require('./ts-test-register.cjs');
const fs=require('node:fs'), path=require('node:path'), z=require('node:zlib'), assert=require('node:assert/strict');
const d='../src/components/polygonExperiment/';
const T=require(d+'territories'), M=require(d+'model'), registry=require(d+'polygonRegistry').default;
const {generateContinuousSite}=require(d+'continuousDesign');
const {formOffice}=require(d+'workspaceStudy');
const edge='void-edge-workspace';
async function main(){
 const api=await require('manifold-3d/manifold.js').default();
 api.setup();
 T.geometryKernel=async()=>api;
 global.fetch=async url=>new Response(fs.readFileSync(path.join('public',new URL(url,'http://localhost').pathname)));
 assert.equal(M.officePlacement(undefined,edge),'boundary');
 // This territory cannot fit even one 40 ft square.
 const narrow=api.CrossSection.square([32,72],true);
 try{
  for(const mode of ['native','adaptive','boundary']){
   const result=formOffice(api,edge,mode,narrow,[0,0],0,[],20,0);
   try{
    assert.equal(result.office.mode,'boundary');
    assert(result.footprintArea>0&&result.outside<=.001&&result.office.letterOutside<=.001);
    assert(result.height<=20.001&&result.office.studies.length>0);
   }finally{result.solid.delete();}
  }
  assert.throws(()=>formOffice(api,edge,'native',narrow,[0,0],0,[],15,0),/20 ft height/);
 }finally{narrow.delete();}
 const exported=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2])).settings:null;
 const site=exported?.site??JSON.parse(z.gunzipSync(fs.readFileSync('public/approved-miami-clusters/5012c4a1.json.gz'))).reference.site;
 console.log(site.fingerprint);
 const st=exported??M.withImportedSite(M.initialState(),site);
 for(const [i,zone] of site.zones.entries()){
  const a=M.newAssignment();
  a.shares['linear-edge-gallery']=0;
  for(const id of ['vertical-walls',i?edge:'open-hall-workspace','cascaded-terraced-plates','folded-undulating-work-surface'])a.shares[id]=25;
  if(!exported){
   st.assignments[zone.id]=a;
   st.territoryByZone[zone.id]={controls:{...T.defaults(),clustering:i?73:79},results:{}};
  }
  assert.deepEqual(st.assignments[zone.id].shares,a.shares);
  assert.equal(st.territoryByZone[zone.id].controls.clustering,i?73:79);
 }
 const batch=await generateContinuousSite(st,registry,()=>null,console.log);
 assert.equal(batch.records.length,2);
 for(const {architecture:a} of batch.records){
  const plan=batch.territoryByZone[a.zoneId].results.area;
  console.log(a.zoneId,a.validation,plan.territories.map(t=>[t.typology,t.achievedPercent]));
  assert.equal(a.provenance.members.length,4);
  assert(plan.territories.every(t=>t.requestedPercent===25&&Math.abs(t.achievedPercent-25)<.001));
  assert(plan.metrics.valid&&plan.metrics.overlap<=.001);
  assert(a.validation.outsideArea<=a.validation.areaToleranceFeet2&&a.validation.protectedArea<=.001);
  assert(a.provenance.heightRegions.every(h=>h.builtFeet<=h.capFeet+.001&&h.excessAreaFeet2<=.001));
  for(const m of a.provenance.members){
   assert(m.footprintAreaFeet2>0);
   if(m.typology===edge){
    console.log('Void Edge',m.office.mode,m.office.studies.length,m.footprintAreaFeet2,m.outsideFeet2,m.office.letterOutside);
    assert(m.office.studies.length&&m.office.letterOutside<=.001&&m.outsideFeet2<=.001);
   }
  }
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
