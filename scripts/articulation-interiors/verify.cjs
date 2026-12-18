const fs = require('node:fs'),
  path = require('node:path'),
  z = require('node:zlib'),
  assert = require('node:assert/strict');
const {
  out,
  previous,
  campus,
  names,
  read,
  save,
  meshes,
  hash,
  checkpoint
} = require('./project.cjs');
const {
  compareOBJ
} = require('../articulation-source/verify.cjs');
const {
  obj
} = require('../articulation-source/build.cjs');
function checkObjects(name, update = false) {
  const parts = meshes(out, name + '.glb'),
    used = new Set();
  if (update) obj(name, parts, out);
  const normalized = parts.map(e => {
    const id = e.id.replace(/\s+/g, '_');
    let group = id,
      index = 1;
    while (used.has(group)) group = id + '.' + ++index;
    used.add(group);
    return {
      ...e,
      id: group
    };
  });
  const file = path.join(out, name + '.obj.gz');
  const text = z.gunzipSync(fs.readFileSync(file)).toString('utf8');
  assert.ok(text.includes('mtllib Miami.mtl'));
  const mesh = compareOBJ(text, normalized);
  return {
    name,
    ...mesh,
    glbSha256: hash(path.join(out, name + '.glb')),
    objSha256: hash(file)
  };
}
function verify() {
  const review = read(out, 'Review'),
    prior = read(previous, 'Review'),
    site = read(out, 'Site-checks'),
    summary = [];
  assert.equal(review.series.length, 19);
  assert.deepEqual(review.series.map(s => s.name), prior.series.map(s => s.name));
  assert.ok(review.series.filter(r => r.kind !== 'cinematic').every(r => r.complete));
  assert.ok(site.cinematic.every(r => r.blocked === 0));
  for (const b of site.bands) {
    assert.ok(b.totalExcessFt3 < .01 && b.openSurfaceExcessFt2 < .005, 'Height excess in ' + b.name + ' ' + b.region);
  }
  let fields = 0;
  for (const name of names) {
    const m = read(out, name),
      before = read(previous, name),
      scan = read(out, name + '-measure');
    const typology=read(out,name+'-typology-checks');
    assert.equal(typology.modelSHA,m.sha256);
    assert.ok(scan.routes.filter(r=>r.name.includes('upper garden promenade')||r.name.includes('exterior gallery stair')).every(r=>r.complete));
    const inventory = read(out, name + '-fields');
    fields += inventory.length;
    assert.deepEqual(m.bands, before.bands);
    assert.deepEqual(m.polygon, before.polygon);
    assert.equal(m.scale, before.scale);
    assert.equal(m.checkpoint, checkpoint);
    assert.equal(m.sourceGeometry, before.sourceGeometry);
    assert.equal(m.previous, hash(path.join(previous, name + '.glb')));
    assert.equal(m.sha256, hash(path.join(out, m.file)));
    assert.ok(m.removedFt3 > 0);
    assert.ok(scan.probes.every(p => p.samples === p.supported));
    assert.ok(read(out, name + '-drawings').every(d => fs.statSync(path.join(out, d.file)).size > 0));
    for (const stage of ['previous', 'final']) {
      const data = read(out, name + '-' + stage + '-studies'),
        file = stage === 'final' ? m.sha256 : m.previous;
      assert.equal(data.length, m.regions.length);
      for (const [i, r] of data.entries()) {
        assert.equal(r.id, m.regions[i].id);
        assert.equal(r.assetSha256, file);
        assert.equal(r.published.centralized, null);
        assert.equal(r.refined.centralized, null);
      }
    }
    const whole = read(out, name + '-final-whole')[0];
    assert.equal(whole.assetSha256, m.sha256);
    assert.equal(whole.refined.centralized, null);
    const library = review.buildings.find(b => b.name === name).assets;
    for (const asset of Object.values(library)) assert.equal(asset.sha256, hash(path.resolve(campus, asset.file)));
    summary.push({
      name,
      original: before.parent,
      originalGeometryFingerprint: m.sourceGeometry,
      originalModel: library.original.sha256,
      previous: m.previous,
      model: m.sha256,
      regions: m.regions.length,
      fields: inventory.length,
      gardens: m.gardens.length,
      removedFt3: m.removedFt3,
      bearings: scan.probes,
      partialConnections: scan.routes.filter(r => !r.complete).map(r => ({
        route: r.name,
        length: r.length,
        blocked: r.blocked
      })),
      geometry: read(out, name + '-exchange')
    });
  }
  assert.equal(fields, 110);
  assert.ok(fs.statSync(path.join(out, 'Miami-site.glb')).size > 1000000);
  const report = fs.readFileSync(path.join(out, 'Report.html'), 'utf8');
  for (const m of report.matchAll(/(?:src|href)="([^"#]+)"/g)) assert.ok(fs.existsSync(path.resolve(out, m[1])), m[1]);
  for (const v of review.files) assert.ok(fs.statSync(path.join(out, v.file)).size > 0);
  save('Verification', {
    checkpoint,
    fields,
    buildings: summary,
    drawings: review.files.length,
    paths: review.series.length,
    cinematic: site.cinematic,
    heightChecks: site.bands,
    combined: read(out, 'Campus-exchange'),
    centralized: 'Pending floor-by-floor architectural confirmation'
  });
  console.log(fields + ' fields, ' + review.files.length + ' views and drawings, ' + review.series.length + ' camera paths, exact OBJ coordinate checks and six height bands verified');
}
if (process.argv[2] === 'objects') {
  const name = process.argv[3];
  save(name + '-exchange', checkObjects(name, process.argv.includes('--write')));
} else verify();
