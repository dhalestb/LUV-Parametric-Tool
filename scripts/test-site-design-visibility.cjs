'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {gunzipSync}=require('node:zlib');
require('./ts-test-register.cjs');
const {visibilityStatus}=require('../src/components/polygonExperiment/orientationPresentation.ts');
const {savedClusterSelection,selectSiteClusterForm}=require('../src/components/polygonExperiment/orientationStore.ts');
const {savedClusterOffset}=require('../src/components/polygonExperiment/savedClusterPlacement.ts');
const archive=JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname,'../fixtures/site-development-checkpoint/miami-session.json.gz'))));
const source=archive.orientations.find(r=>r.site.origin!=='fixture');
assert.ok(source,'A saved site study is required');
const saved=structuredClone(source);
saved.site.coordinates.unitAssumption='unresolved';
const original=JSON.stringify(saved),site=structuredClone(saved.site);
site.coordinates.unitAssumption='confirmed';
site.revision+=':confirmed';
const view={id:saved.id,siteVisible:true,letters:false,organizing:false,boundaries:false};
const status=current=>visibilityStatus(view,saved,current.zones,current,false,'',true);
assert.equal(status(site).visible,true,'Existing architecture displays after confirming the same physical coordinate frame');
assert.equal(visibilityStatus(view,saved,site.zones,site,false,'',false).visible,false,'Hidden layers stay hidden');
assert.equal(visibilityStatus({...view,siteVisible:false},saved,site.zones,site,false,'',true).visible,false,'Explicit site visibility is respected');
let blocked=0;
for(const change of [
 s=>s.coordinates.unitAssumption='unresolved',
 s=>s.coordinates.feetPerModel*=3.28084,
 s=>s.coordinates.unit='inches',
 s=>s.coordinates.origin[0]+=1,
 s=>s.coordinates.elevationDatum+=1,
 s=>s.coordinates.northDeg+=15,
 s=>s.coordinates.rhinoZToGltfY=!s.coordinates.rhinoZToGltfY,
 s=>s.zones.find(z=>z.id===saved.zoneId).polygon[0][0]+=1,
 s=>s.zones.find(z=>z.id===saved.zoneId).holes.push([[0,0],[1,0],[0,1]]),
 s=>s.exclusions.push({id:'changed',polygon:[[0,0],[1,0],[0,1]]}),
 s=>s.corridors.push({id:'changed',points:[[0,0],[1,0]],widthFeet:2}),
 s=>s.reservedAreas.push({id:'changed',polygon:[[0,0],[1,0],[0,1]]}),
 s=>s.name+=' another site',
]){
 const altered=structuredClone(site);change(altered);
 assert.equal(status(altered).visible,false,'A physical source change or unresolved current units must remain blocked');blocked++;
}
assert.equal(JSON.stringify(saved),original,'Saved geometry and source metadata remain immutable');
const other={...saved,id:'other',zoneId:'other-zone',geometryHash:'other-hash'};
const direct=savedClusterSelection([saved,other]);
assert.deepEqual(direct.siteGroup.map(i=>i.id),[saved.id,other.id]);
const [firstForm,secondForm]=direct.siteGroup;
const hidden=selectSiteClusterForm(direct,firstForm,false);
assert.equal(hidden.siteGroup.find(item=>item.id===firstForm.id).hidden,true);
assert.deepEqual(hidden.siteGroup.find(item=>item.id===secondForm.id),secondForm);
const bothOff=selectSiteClusterForm(hidden,secondForm,false);
assert.ok(bothOff.siteGroup.every(item=>item.hidden));
const reopened=selectSiteClusterForm(JSON.parse(JSON.stringify(bothOff)),firstForm,true);
assert.deepEqual(reopened.siteGroup.filter(item=>!item.hidden).map(item=>item.id),[firstForm.id]);
const switched=selectSiteClusterForm(reopened,{...secondForm,id:'alternative-version'},true);
assert.deepEqual(switched.siteGroup.map(item=>item.id),[firstForm.id,'alternative-version']);
const fromHiddenGroup=selectSiteClusterForm({...direct,siteVisible:false},secondForm,true);
assert.deepEqual(fromHiddenGroup.siteGroup.filter(item=>!item.hidden).map(item=>item.id),[secondForm.id]);
assert.deepEqual(direct,savedClusterSelection([saved,other]));
const onSite=(record=saved,selection=direct)=>visibilityStatus({...selection,id:saved.id},record,[],null,false,'',true).visible;
assert.equal(onSite(),true,'A direct load can display a saved cluster even when the live polygons cannot be imported');
assert.equal(onSite({...saved,geometryHash:'stale'}),false);
assert.equal(onSite(other),false);
assert.equal(onSite({...saved,site:{...saved.site,origin:'fixture'}}),false);
assert.equal(onSite(saved,{...direct,siteVisible:false}),false);
const square=[[10,10],[30,10],[30,30],[10,30]],zone={id:saved.zoneId,polygon:square};
const sample={...saved,site:{...saved.site,modelReference:{id:'miami-waterfront',scale:4},zones:[zone]}};
const project={name:site.name,zones:[zone],import:{sampleId:'miami-waterfront',modelFeetPerUnit:3},coordinates:site.coordinates};
const snapshots=JSON.stringify([sample,project]);
assert.deepEqual(savedClusterOffset(sample,project),[0,0,0]);
assert.deepEqual(savedClusterOffset(sample,{...project,zones:[{...zone,polygon:square.map(([x,z])=>[x+40,z-50])}]},saved.parameters.datum+2),[40,2,-50]);
for(const zones of [[],[{...zone,polygon:[[0,0]]}],[zone,zone]]){
  assert.deepEqual(savedClusterOffset(sample,{...project,zones}),[-5,0,-5],'Missing, invalid or ambiguous zones use the calibrated model anchor');
}
assert.deepEqual(savedClusterOffset(sample,{...project,zones:[],import:{sampleId:'other-model',modelFeetPerUnit:3}}),[0,0,0]);
assert.equal(JSON.stringify([sample,project]),snapshots);
console.log('PASS: direct placement for single and paired selections, identity checks, current zone alignment, model-scale fallback and immutable saved geometry.');
console.log(`PASS: confirmed identical frame displays saved architecture; ${blocked} source-change cases blocked; hidden layers and saved snapshot preserved.`);
