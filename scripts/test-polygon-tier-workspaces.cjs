// Run from the LUV project root with the project's installed dependencies.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{
 compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
}).outputText,p);
const d='../src/components/polygonExperiment/';
const {formOffice,isOffice}=require(d+'workspaceStudy');
const {initialState,loadState,newAssignment,officePlacement}=require(d+'model');
const registry=require(d+'polygonRegistry').default;
const {adapterForVariant}=require(d+'adapters');
const {categoryByTypology}=require(d+'typologyCategories');
const ids=['cascaded-terraced-plates','folded-undulating-work-surface'];
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
async function test(){
 const api=await require('manifold-3d/manifold.js').default();api.setup();
 const prior=initialState();prior.assignments.example=newAssignment();
 for(const id of ids){
  delete prior.profiles[id];delete prior.assignments.example.shares[id];delete prior.assignments.example.variants[id];
 }
 const restored=loadState(JSON.stringify(prior)).assignments.example;
 assert.equal(restored.shares['linear-edge-gallery'],100);
 for(const id of ids){
  assert(isOffice(id));assert.equal(categoryByTypology[id],'Workspaces');
  assert.equal(officePlacement(undefined,id),'boundary');assert.equal(restored.shares[id],0);
  assert.equal(adapterForVariant(registry,id,restored.variants[id]).typology,id);
  const n=id===ids[0]?40:60;
  for(const [name,contours,mode] of [
   ['fixed',[rect(0,0,n,n)],'native'],
   ['concave',[[[0,0],[100,0],[100,40],[40,40],[40,80],[0,80]]],'boundary'],
   ['protected',[rect(0,0,60,60),rect(20,20,20,20)],'boundary'],
   ['taper',[[[0,0],[103,0],[65,60],[0,80]]],'boundary'],
  ]){
   const region=new api.CrossSection(contours,'EvenOdd');
   try{
    const result=formOffice(api,id,mode,region,[200,-100],8,[],20,0);
    try{
     assert.equal(result.solid.status(),'NoError');assert(result.solid.volume()>0);
     assert(result.height<=20.001&&result.height>0);
     assert(result.footprintArea>0&&result.footprintArea<=region.area()+.001);
     assert(result.outside<=.001&&result.office.letterOutside<=.001);
     assert(result.letters.length&&result.layers.length&&result.parts.length);
     assert(result.letters.some(l=>l.letter==='L'));
     if(id===ids[0])assert(result.letters.some(l=>l.letter==='V'));
     assert(result.parts.every(p=>p.sources.length&&p.sources.every(s=>result.letters.some(l=>l.id===s))));
     console.log(id,name,result.office.studies.length,'fields',result.letters.length,'letters',
      (100*result.footprintArea/region.area()).toFixed(2)+'% projected coverage',result.missing.toFixed(2),'ft² open');
    }finally{result.solid.delete();}
   }finally{region.delete();}
  }
  const narrow=api.CrossSection.square([12,80]),site=api.CrossSection.square([80,80]);
  try{
   assert.throws(()=>formOffice(api,id,'boundary',narrow,[0,0],0,[],20,0),/cannot fit/);
   assert.throws(()=>formOffice(api,id,'boundary',site,[0,0],0,[{section:site,cap:15}],60,0),/20 ft/);
  }finally{narrow.delete();site.delete();}
 }
}
test().catch(e=>{console.error(e);process.exitCode=1;});
