'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {gunzipSync}=require('node:zlib');
require('./ts-test-register.cjs');
const {visibilityStatus}=require('../src/components/polygonExperiment/orientationPresentation.ts');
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
console.log(`PASS: confirmed identical frame displays saved architecture; ${blocked} source-change cases blocked; hidden layers and saved snapshot preserved.`);
