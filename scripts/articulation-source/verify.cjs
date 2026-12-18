const fs = require('node:fs'),
  path = require('node:path'),
  z = require('node:zlib'),
  assert = require('node:assert/strict');
const {
    root,
    base,
    survey,
    parent,
    height,
    digest
  } = require('../articulation-refinement-solids.cjs'),
  {
    out: old
  } = require('../articulation-campus/model.cjs'),
  {
    elements
  } = require('../articulation-campus/inspect.cjs');
const {
    NodeIO
  } = require('@gltf-transform/core'),
  {
    ALL_EXTENSIONS
  } = require('@gltf-transform/extensions');
const out = path.join(base, 'production-2b1/v1'),
  read = n => JSON.parse(fs.readFileSync(path.join(out, n + '.json')));
function compareOBJ(text, items) {
  const targets = new Map(items.map(e => [e.id.replace(/\s+/g, '_'), e.mesh]));
  const lines = text.split('\n');
  let current,
    faces = 0,
    vertices = 0,
    localFaces = 0,
    localVertices = 0,
    offset = 0,
    deviation = 0;
  const seen = new Set();
  const finish = () => {
    if (!current) return;
    assert.equal(localFaces * 3, current.indices.length);
    assert.equal(localVertices, current.positions.length / 3);
  };
  for (const l of lines) {
    if (l.startsWith('o ')) {
      finish();
      const name = l.slice(2);
      assert.ok(!seen.has(name), 'Duplicate object ' + name);
      seen.add(name);
      current = targets.get(name);
      assert.ok(current, name);
      localFaces = 0;
      localVertices = 0;
      offset = vertices;
    }
    if (l.startsWith('v ')) {
      const p = l.slice(2).split(' ').map(Number);
      assert.equal(p.length, 3);
      for (let k = 0; k < 3; k++) deviation = Math.max(deviation, Math.abs(p[k] - current.positions[localVertices * 3 + k]));
      vertices++;
      localVertices++;
    }
    if (l.startsWith('f ')) {
      const p = l.slice(2).split(' ').map(Number);
      for (let k = 0; k < 3; k++) assert.equal(p[k] - offset - 1, current.indices[localFaces * 3 + k]);
      faces++;
      localFaces++;
    }
  }
  finish();
  assert.equal(seen.size, items.length);
  assert.ok(deviation < .00014, 'OBJ displacement ' + deviation);
  return {
    objects: seen.size,
    vertices,
    faces,
    maxCoordinateErrorFeet: deviation
  };
}
async function check() {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS),
    results = [],
    review = read('Review');
  for (const b of review.buildings) {
    const n = b.name,
      m = read(n),
      checks = read(n + '-measure'),
      raw = fs.readFileSync(path.join(root, 'approved-miami-clusters', m.parent.slice(0, 8) + '.json.gz'));
    assert.equal(digest(raw), m.archive);
    const arch = parent({
      parent: m.parent
    });
    assert.equal(arch.geometryHash, m.sourceGeometry);
    const part = elements(path.relative(old, path.join(out, n + '.glb'))),
      ref = elements(path.relative(old, path.join(out, n + '-original.glb')))[0].mesh;
    assert.equal(ref.indices.length, arch.architecture.indices.length);
    let error = 0;
    for (let i = 0; i < ref.indices.length; i++) assert.equal(ref.indices[i], arch.architecture.indices[i]);
    for (let i = 0; i < ref.positions.length; i++) error = Math.max(error, Math.abs(arch.architecture.positions[i] - ref.positions[i]));
    assert.ok(error < .00014);
    const obj = compareOBJ(z.gunzipSync(fs.readFileSync(path.join(out, n + '.obj.gz'))).toString(), part);
    const refText = ['o original', ...Array.from({
      length: ref.positions.length / 3
    }, (_, i) => 'v ' + arch.architecture.positions.slice(3 * i, 3 * i + 3).join(' ')), ...Array.from({
      length: ref.indices.length / 3
    }, (_, i) => 'f ' + arch.architecture.indices.slice(3 * i, 3 * i + 3).map(v => v + 1).join(' '))].join('\n');
    const originalOBJ = compareOBJ(refText, [{
      id: 'original',
      mesh: ref
    }]);
    assert.equal(obj.faces, m.triangles);
    assert.equal(m.ledger.length, arch.components.length);
    assert.ok(checks.checks.every(v => v.highFaces === 0));
    assert.ok(checks.probes.every(v => v.clear));
    for (const v of Object.values(b.assets)) assert.equal(digest(fs.readFileSync(path.join(old, v.file))), v.sha256);
    const model = await io.read(path.join(out, n + '.glb'));
    const unit = model.getRoot().listScenes()[0].listChildren()[0].getScale();
    assert.ok(unit.every(x => x === .3048));
    results.push({
      name: n,
      parent: m.parent,
      originalArchive: m.archive,
      originalGeometry: m.sourceGeometry,
      finished: m.sha256,
      originalTriangles: ref.indices.length / 3,
      originalOBJ,
      derivativeOBJ: obj,
      glbUnits: unit,
      ledger: m.ledger.length,
      placement: height.clusters.find(c => c.id === m.parent).coordinates,
      faceExceedances: checks.checks.map(c => c.highFaces)
    });
  }
  const context = await io.read(path.join(out, 'Miami-site.glb')),
    models = await io.read(path.join(out, 'Campus.glb'));
  const siteChecks = read('Site-checks');
  assert.equal(siteChecks.bands.length, 6);
  assert.ok(siteChecks.bands.every(v => v.totalExcessFt3 < .001 && v.addedExcessFt3 < .001 && v.edgeInsetFeet <= .002));
  assert.ok(siteChecks.cinematic.length === 2 && siteChecks.cinematic.every(v => v.tested > 0 && v.blocked === 0));
  const court = review.series.find(r => r.name.startsWith('G · Exchange court'));
  assert.ok(court?.complete, 'Court route');
  const scene = context.getRoot().getDefaultScene();
  assert.ok(scene.listChildren().some(n => n.getName() === 'Miami waterfront context'));
  assert.ok(context.getRoot().listMeshes().length >= models.getRoot().listMeshes().length + 703);
  const combinedOBJ = compareOBJ(z.gunzipSync(fs.readFileSync(path.join(out, 'Campus.obj.gz'))).toString(), elements(path.relative(old, path.join(out, 'Campus.glb'))));
  for (const f of review.files) assert.ok(fs.statSync(path.join(out, f.file)).size > 150);
  const claims = {
    checkpoint: '1c026c7a7d5004192b893c5b5afa51bfa66fe31a',
    models: results,
    combinedOBJ,
    siteMeshes: context.getRoot().listMeshes().length,
    drawings: review.files.length,
    paths: review.series.length,
    court: {
      complete: court.complete,
      feet: court.length
    },
    centralized: 'Pending floor review'
  };
  fs.writeFileSync(path.join(out, 'Verification.json'), JSON.stringify(claims));
  console.log(results.map(x => [x.name, x.derivativeOBJ.faces, x.derivativeOBJ.maxCoordinateErrorFeet]), claims.drawings, claims.court);
}
module.exports = { compareOBJ };
if (require.main === module) check().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
