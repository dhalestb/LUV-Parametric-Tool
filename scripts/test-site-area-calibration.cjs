'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{gunzipSync}=require('node:zlib');
global.ProgressEvent=class ProgressEvent {constructor(type,fields){this.type=type;Object.assign(this,fields);}};
require('./ts-test-register.cjs');
const {polygonArea}=require('../src/components/siteDevelopment/geometry.ts');
const {loadSiteFromArrayBuffer,applySiteCoordinates}=require('../src/components/siteDevelopment/siteImport.ts');
const {calibrateSiteArea,calibratedHeightRecords}=require('../src/components/siteDevelopment/siteAreaCalibration.ts');
const {parseProject,serializeProject}=require('../src/components/siteDevelopment/projectStore.ts');
const {importSite,withImportedSite,initialState,newAssignment}=require('../src/components/polygonExperiment/model.ts');
const {defaults}=require('../src/components/polygonExperiment/territories.ts');

async function main(){
  // Keep real GLB geometry/transforms; omit material textures for headless measurement.
  const glb=fs.readFileSync('public/samples/miami-waterfront.glb');
  const jsonLength=glb.readUInt32LE(12),json=JSON.parse(glb.subarray(20,20+jsonLength).toString());
  for(const mesh of json.meshes)for(const p of mesh.primitives)delete p.material;
  delete json.materials;delete json.textures;delete json.images;
  const binary=glb.subarray(28+jsonLength);
  json.buffers=[{byteLength:binary.length,uri:'data:application/octet-stream;base64,'+binary.toString('base64')}];
  const raw=new TextEncoder().encode(JSON.stringify(json));
  const loaded=await loadSiteFromArrayBuffer(raw.buffer,'miami-waterfront.gltf');
  const archive=JSON.parse(gunzipSync(fs.readFileSync('fixtures/site-development-checkpoint/miami-session.json.gz')));
  const project=parseProject(archive.localStorage['vul-site-development-v1']);
  project.import.modelFeetPerUnit=3.280839895;
  project.coordinates.unitAssumption='confirmed';
  const footprint=applySiteCoordinates(loaded.info,{...project.coordinates,feetPerModel:project.import.modelFeetPerUnit}).suggestedZone;
  const original=JSON.stringify(project);
  const next=calibrateSiteArea(project,footprint,246390,'User project reference');
  const factor=next.import.areaCalibration.linearFactor;
  const corrected=applySiteCoordinates(loaded.info,{...project.coordinates,feetPerModel:next.import.modelFeetPerUnit}).suggestedZone;
  assert.ok(Math.abs(polygonArea(corrected)-246390)<1e-6);
  for(const zone of project.zones){
    const updated=next.zones.find(z=>z.id===zone.id);
    assert.ok(Math.abs(polygonArea(updated.polygon)/polygonArea(zone.polygon)-factor*factor)<1e-10);
    assert.deepEqual(updated.typologies,zone.typologies);
    assert.equal(updated.maxHeightFeet,zone.maxHeightFeet);
    assert.equal(updated.minEdgeClearanceFeet,zone.minEdgeClearanceFeet);
  }
  assert.deepEqual(next.constraints,project.constraints);
  assert.equal(JSON.stringify(project),original);
  assert.equal(next.activeAlternativeId,null);
  assert.deepEqual(next.alternatives.map(a=>a.clusters),project.alternatives.map(a=>a.clusters));
  assert.ok(next.alternatives.every(a=>a.stale));
  assert.equal(calibrateSiteArea(next,corrected,246390,'same'),next,'Repeated calibration is a no-op');
  const restored=parseProject(serializeProject(next));
  assert.deepEqual(restored.import,next.import,'Calibration survives project save/reopen');
  const records=project.zones.map(z=>({source:{zoneId:z.id,polygon:z.polygon,coordinates:project.coordinates},regions:[{id:'height',role:'water',heightFeet:20,polygon:z.polygon,contours:[z.polygon]}]}));
  const recordSnapshot=JSON.stringify(records),updatedRecords=calibratedHeightRecords(records,project,next);
  assert.equal(JSON.stringify(records),recordSnapshot);
  assert.equal(updatedRecords.length,records.length*2);
  for(const r of updatedRecords.slice(records.length)){
    assert.equal(r.regions[0].heightFeet,20);
    assert.deepEqual(r.regions[0].polygon,next.zones.find(z=>z.id===r.source.zoneId).polygon);
    assert.deepEqual(r.regions[0].contours,[r.regions[0].polygon]);
  }
  let state=withImportedSite(initialState(),await importSite(JSON.stringify(project),'file'));
  state.generation={method:'typology-area',zones:{}};
  for(const z of state.site.zones){
    const assignment=newAssignment();for(const t in assignment.shares)assignment.shares[t]=0;
    assignment.shares['open-hall-workspace']=25;assignment.shares['linear-edge-gallery']=75;
    state.assignments[z.id]=assignment;
    state.generation.zones[JSON.stringify([state.site.fingerprint,z.id])]={letterTargets:{'open-hall-workspace':100},officeModes:{'open-hall-workspace':'boundary'},distributeWorkspaceForms:true};
    state.territoryByZone[z.id]={controls:{...defaults(),reserved:[{id:'reserve',polygon:z.polygon}]},results:{area:{old:true}}};
  }
  const oldState=JSON.stringify(state),site=await importSite(JSON.stringify(next),'file'),fresh=withImportedSite(state,site);
  assert.deepEqual(fresh.assignments,state.assignments,'Both zones retain their percentage allocations');
  for(const z of site.zones){
    const key=JSON.stringify([site.fingerprint,z.id]);
    assert.equal(fresh.generation.zones[key].letterTargets['open-hall-workspace'],100);
    assert.equal(fresh.generation.zones[key].officeModes['open-hall-workspace'],'boundary');
    assert.deepEqual(fresh.territoryByZone[z.id].results,{},'Old territories are invalidated');
    assert.deepEqual(fresh.territoryByZone[z.id].controls.reserved[0].polygon,z.polygon);
  }
  assert.equal(JSON.stringify(state),oldState,'Old polygon study is unchanged');
  const unrelated=structuredClone(site);unrelated.zones[0].polygon[0][0]+=1;
  assert.notDeepEqual(withImportedSite(state,unrelated).assignments[unrelated.zones[0].id],state.assignments[unrelated.zones[0].id]);
  for(const invalid of [0,-1,NaN,Infinity])assert.throws(()=>calibrateSiteArea(project,footprint,invalid,''));
  console.log(JSON.stringify({passed:true,originalAreaFeet2:polygonArea(footprint),correctedAreaFeet2:polygonArea(corrected),linearFactor:factor,modelFeetPerUnit:next.import.modelFeetPerUnit,zones:next.zones.map(z=>({name:z.name,areaFeet2:polygonArea(z.polygon)})),checks:'Real model measurement; both zones; assignments/manual targets; unchanged architectural dimensions; height records; stale results; reload; idempotence; immutable prior studies'},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
