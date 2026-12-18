// Generate independent review files only. Never open a browser study store.
require('./ts-test-register.cjs');
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const d='../src/components/polygonExperiment/';
const T=require(d+'territories'),M=require(d+'model'),registry=require(d+'polygonRegistry').default;
const {generateContinuousSite,generateSingleFlatDeep}=require(d+'continuousDesign');
const {projectMesh}=require(d+'continuousFormation');
const [out,which='all',angle='90',seed='2041',cluster='both']=process.argv.slice(2);
const ids=['cascaded-terraced-plates','folded-undulating-work-surface'];
const shares={cascade:{[ids[0]]:100},folded:{[ids[1]]:100},mixed:{
 'linear-edge-gallery':10,'vertical-void-lobby':10,'flat-deep-plan-plate':10,
 'open-hall-workspace':20,'void-edge-workspace':25,[ids[0]]:12.5,[ids[1]]:12.5}};
const write=(name,value)=>fs.writeFileSync(path.join(out,name),value,{flag:'wx'});
function readSite(){
 const entries=[['5012c4a1','c750e978d6b89b7a20ff561787cd1d538d27e045008db79e457c9de18267436c'],['9071c4ff','51cab52895c1395f921865b9f2880c827bbac843725dc80972265a7b5f4fab1c']];
 let site;
 for(const [prefix,sha] of entries){
  const bytes=z.gunzipSync(fs.readFileSync('public/approved-miami-clusters/'+prefix+'.json.gz'));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),sha);
  const {reference}=JSON.parse(bytes);
  if(site)assert.deepEqual(reference.site.zones.map(v=>v.polygon),site.zones.map(v=>v.polygon));
  site=reference.site;
 }
 return site;
}
async function main(){
 fs.mkdirSync(out,{recursive:true});
 const api=await require('manifold-3d/manifold.js').default();api.setup();T.geometryKernel=async()=>api;
 global.fetch=async url=>new Response(fs.readFileSync(path.join('public',new URL(url,'http://localhost').pathname)));
 const site=readSite();
 for(const [name,allocation] of Object.entries(shares)){
  if(which!=='all'&&name!==which)continue;
  const st={...M.initialState(),site,selected:site.zones.map(v=>v.id),focus:site.zones[0].id,generation:{method:'typology-area',zones:{}}};
  for(const zone of site.zones){
   const a=M.newAssignment();Object.assign(a.shares,{'linear-edge-gallery':0},allocation);
   st.assignments[zone.id]=a;
   st.generation.zones[JSON.stringify([site.fingerprint,zone.id])]={officeModes:{'void-edge-workspace':'native'},flatDeepMode:'boundary'};
   st.territoryByZone[zone.id]={controls:{...T.defaults(),clustering:100,seed:+seed,areaCutAngle:+angle},results:{}};
  }
  const cases=cluster==='both'?site.zones:site.zones.filter(v=>v.name.startsWith(cluster));
  const records=[];
  if(name==='mixed'){
   const batch=await generateContinuousSite(st,registry,()=>null,console.log);
   Object.assign(st.territoryByZone,batch.territoryByZone);
   records.push(...batch.records);
  }else for(const zone of cases){
   console.time(name+zone.name);
   const controls=T.compositionControls(T.hallControls(st.territoryByZone[zone.id].controls,true));
   const area=T.generateTerritories(api,site,zone,st.assignments[zone.id],controls,'area',registry);
   st.territoryByZone[zone.id]={controls,results:{area}};
   records.push(await generateSingleFlatDeep(st,registry,zone,null,undefined,Object.keys(allocation)[0]));
   console.timeEnd(name+zone.name);
  }
  for(const {architecture:a,orientation:o} of records){
   const zone=site.zones.find(v=>v.id===a.zoneId),plan=st.territoryByZone[a.zoneId].results.area;
   const slug=name+'-'+zone.name.split(' ')[0],p=a.provenance;
   assert.deepEqual(p.heightRegions.map(h=>h.capFeet).sort(),[20,40,60]);
   assert(p.heightRegions.every(h=>h.builtFeet<=h.capFeet+.001&&h.excessAreaFeet2<=.001));
   assert(a.validation.outsideArea<=.001&&a.validation.protectedArea<=.001&&plan.metrics.overlap<=.001);
   const members=p.members.map(m=>{
    const t=plan.territories.find(t=>t.id===m.territory);
    if(M.isTier(m.typology)){
     assert(m.office.letterOutside<=.001&&m.outsideFeet2<=.001&&m.office.studies.length);
     const region=new api.CrossSection(t.contours,'NonZero');
     const parts=a.components.filter(c=>c.id.startsWith(m.typology+'-')).map(c=>projectMesh(api,c.mesh,[0,0]));
     const foot=api.CrossSection.union(parts),escape=foot.subtract(region);
     assert(escape.area()<=.001&&Math.abs(foot.area()-m.footprintAreaFeet2)<.05);
     for(const s of [...parts,foot,region,escape])s.delete();
    }
    return {type:m.typology,allocated:m.territoryAreaFeet2,area:m.footprintAreaFeet2,unused:m.missingFeet2,percent:100*m.footprintAreaFeet2/m.territoryAreaFeet2,
     guides:m.sourceCount,fields:m.office?.studies.length,version:m.office?.version,letterOutside:m.office?.letterOutside,outside:m.outsideFeet2};
   });
   const result={slug,zone:zone.id,alternativeId:o.id,geometryHash:a.geometryHash,area:plan.allocatableArea,footprint:a.validation.footprintArea,unused:a.validation.missingFeet2,
    coverage:100*a.validation.footprintArea/plan.allocatableArea,validation:a.validation,heights:p.heightRegions,counts:o.counts,members};
   console.log(JSON.stringify(result));
   write(slug+'.json',JSON.stringify(result,null,2));
   write(slug+'.json.gz',z.gzipSync(JSON.stringify({version:1,orientation:o,design:{architecture:a},plan}),{level:2}));
  }
  write(name+'-settings.json',JSON.stringify({settings:st}));
 }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
