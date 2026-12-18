require('./ts-test-register.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {boundary,assess}=require('./articulation-height-review.cjs');
const source=require('../src/components/polygonExperiment/miami-height-regions.json');
const heights=require('../public/architectural-articulation/inherited-heights.json'),register=require('../public/architectural-articulation/descriptor-register.json');
const records=require('../public/architectural-articulation/development-records.json'),survey=require('../public/architectural-articulation/survey.json');
const {limitsAt}=require('../src/components/articulation/inheritance.ts');
const box=(lo,hi)=>[[lo,lo],[hi,lo],[hi,hi],[lo,hi]];
test('a face enclosing a lower height region fails even with no vertices inside',()=>{
 const domain=boundary([box(2,3)]),mesh={positions:[0,5,0,10,30,0,0,25,10],indices:[0,1,2]};
 const r=assess(mesh,domain,15,0);assert.equal(r.highVertices,0);assert.equal(r.highFaces,1);assert.equal(r.violations[0].face,0);assert.equal(r.max,18.5);
});
test('a vertical face crossing disconnected bands is checked and a face inside a hole is excluded',()=>{
 const domain=boundary([box(0,6),box(1,5),box(8,10)]);
 const mesh={positions:[-2,25,3,12,25,3,-2,0,3,2,32,2,4,32,2,3,32,4],indices:[0,1,2,3,4,5]};
 const r=assess(mesh,domain,20,0);assert.equal(r.highVertices,0);assert.equal(r.highFaces,1);assert.equal(r.max,25);
});
test('archived source and reloaded contour sets coincide in world space, with full mesh coverage',async()=>{
 const api=await require('manifold-3d/manifold.js').default();api.setup();
 for(const h of heights.clusters){
   const raw=fs.readFileSync('public/approved-miami-clusters/'+h.id.slice(0,8)+'.json.gz');
   assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),h.archiveSha256);
   const {orientation:o,design:{architecture:a}}=JSON.parse(zlib.gunzipSync(raw));
   assert.equal(a.geometryHash,h.geometryHash);assert.equal(o.parameters.datum,h.datum);assert.deepEqual(o.site.modelReference,h.model);assert.equal(o.site.fingerprint,h.siteFingerprint);
   assert.deepEqual(o.site.zones[h.zoneOrder-1].polygon,h.polygon);
   assert.deepEqual(h.allVertices,{mapped:h.vertices,unmapped:0,exceeding:0});
   assert.equal(h.faces,a.architecture.indices.length/3);assert.deepEqual(h.coverage.polygon,h.coverage.parcel);assert.equal(h.coverage.polygon.outsideFaces,0);
   const zone=new api.CrossSection([h.polygon],'EvenOdd');
   for(const b of h.bands){
      const native=source.regions.find(v=>v.id===b.role);
      const layer=new api.CrossSection(native.contours.map(r=>r.map(([x,z])=>[x*h.model.scale,z*h.model.scale])),'NonZero');
      const original=layer.intersect(zone),derived=new api.CrossSection(b.contours,'NonZero');
      const missing=original.subtract(derived),extra=derived.subtract(original);
      assert.ok(missing.area()+extra.area()<.001,b.role+' contours shifted');
      assert.ok(Math.abs(b.max-b.archivedMax)<.02);assert.equal(b.cap,native.heightFeet);assert.equal(b.highFaces,0);
      [missing,extra,derived,original,layer].forEach(s=>s.delete());
   }zone.delete();
 }
 assert.deepEqual(heights.combined,{overlapFeet2:0,vertices:391424,faces:794872,highFaces:0});
});
test('all 75 historical values retain identity, method, units and underlying evidence',()=>{
 assert.equal(register.forms.length,15);assert.equal(register.forms.flatMap(f=>f.scores).filter(s=>s.score!==null).length,74);
 for(const f of register.forms){assert.match(f.sha256,/^[a-f0-9]{64}$/);assert.equal(new Set(f.scores.map(s=>s.id)).size,5);
  assert.ok(f.scores.every(s=>(Number.isFinite(s.score)||s.outcome==='NOT_APPLICABLE'&&s.score===null&&s.recordedScore===0)&&s.components.length&&s.version&&s.recordSha256.length===64));}
});
test('study records resolve to the archived components, measured floor and actual site limits',()=>{
 for(const record of records.records){
  const c=survey.clusters.find(s=>s.id===record.cluster),region=c.regions.find(s=>s.id===record.region),h=heights.clusters.find(s=>s.id===c.id);
  assert.deepEqual(region.sources,record.componentIds);assert.deepEqual(region.letters,record.letterIds);
  assert.deepEqual(record.physicalField.cellIndicesXZ,region.cells);assert.equal(record.postDevelopmentMeasurements,null);
  assert.ok(register.forms.some(f=>f.sha256===record.sourceEvaluation.sourceFileSha256&&f.typology===record.primary));
  assert.deepEqual(record.centerLimits,limitsAt(h,region.center[0],region.center[2]).map(b=>[b.role,b.cap]));
  assert.ok(record.centerLimits.length);assert.ok(record.subtractive&&record.additive&&record.protectedCharacteristics.length);
 }
 assert.equal(records.schedule.length,110);assert.equal(records.sectorComparisons.length,10);
});
