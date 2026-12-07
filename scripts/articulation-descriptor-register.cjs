// Usage: node scripts/articulation-descriptor-register.cjs <original Phase 8 pack>
require('./ts-test-register.cjs');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {LATTICE_SLOTS}=require('../src/components/lattice/slots.ts');
const dir=process.argv[2];if(!dir)throw Error('Supply the original evaluation package directory');
const read=name=>fs.readFileSync(path.join(dir,name)),json=name=>JSON.parse(read(name));
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const manifest=json('manifest.json');
const identifiers={
  'gathering-linear':['G5','linear-edge-gallery'],'gathering-plate':['G3','inserted-plate'],
  'gathering-room-within-volume':['G4','room-within-volume'],'gathering-stepped':['G1','vertical-walls'],
  'gathering-void-field':['G2','void-field'],'lobby-cont-hall':['L3','continuous-hall-lobby'],
  'lobby-ground-field':['L4','topographic-ground-field-lobby'],'lobby-linear':['L5','linear-gallery-lobby'],
  'lobby-sequential':['L2','compressed-sequential-lobby'],'lobby-vertical-void':['L1','vertical-void-lobby'],
  'cascaded-workspace':['O2','cascaded-terraced-plates'],'flat-deep-plate-workspace':['O3','flat-deep-plan-plate'],
  'open-hall-workspace':['O1','open-hall-workspace'],'undulating-workspace':['O5','folded-undulating-work-surface'],
  'void-workspace':['O4','void-edge-workspace']
};
const descriptors=['openVolume','visuallyConnected','circulationActivated','verticallyIntegrated','centralized'];
const forms=manifest.forms.map(f=>{
  const [slot,typology]=identifiers[f.formId],item=LATTICE_SLOTS.find(s=>s.id===slot);
  assert.equal(sha(read(f.geometryPath)),f.fileSha256);
  const scores=descriptors.map(id=>{
    const row=json(f.evaluations[id]);
    assert.equal(row.fileSha256,f.fileSha256);assert.equal(row.descriptorId,id);assert.equal(row.formId,f.formId);
    return {id,name:row.descriptorName,version:row.algorithmVersion,recordedScore:row.finalScore,score:row.applicability.outcome==='NOT_APPLICABLE'?null:row.finalScore,outcome:row.applicability.outcome,
      unavailable:row.applicability.unavailable,settings:row.evaluationSettings,components:row.components.map(({name,formula,raw,units,normalization,status,weight})=>({name,formula,raw,units,normalization,status,weight})),record:f.evaluations[id],recordSha256:sha(read(f.evaluations[id]))};
  });
  return {formId:f.formId,slot,typology,name:item.name,category:item.category==='Office'?'Workspace':item.category,
    file:f.filename,geometryPath:f.geometryPath,sha256:f.fileSha256,scores};
});
assert.equal(new Set(forms.map(f=>f.slot)).size,15);
const data={source:manifest.packageName,recorded:manifest.generatedAt,manifestSha256:sha(read('manifest.json')),
 coordinateSystem:manifest.coordinateSystem,suite:manifest.suiteVersion,openVolume:manifest.openVolumeVersion,
 methodTree:'f8d04617ab3ce27063bde54e48371a3ab7913485',forms};
fs.writeFileSync(path.join(__dirname,'../public/architectural-articulation/descriptor-register.json'),JSON.stringify(data));
console.log(forms.length+' source hashes verified, '+forms.flatMap(r=>r.scores).filter(s=>s.score!==null).length+' applicable scores');
