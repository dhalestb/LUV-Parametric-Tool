const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  zlib = require('node:zlib');
const T = require('three'),
  {
    MeshBVH
  } = require('three-mesh-bvh'),
  {
    out,
    readGlb,
    join,
    r3
  } = require('./model.cjs'),
  {
    elements
  } = require('./inspect.cjs'),
  {
    verifyRoutes
  } = require('./validation.cjs');
const read = file => JSON.parse(fs.readFileSync(path.join(out, file))),
  sha = b => crypto.createHash('sha256').update(b).digest('hex');
async function run() {
  if (!globalThis.ProgressEvent) globalThis.ProgressEvent = class {
    constructor(type, options) {
      Object.assign(this, {
        type
      }, options);
    }
  };
  const {
      GLTFLoader
    } = await import('three/examples/jsm/loaders/GLTFLoader.js'),
    bs = ['Northern', 'Southern'].map(n => read(n + '.json')),
    site = read('Site.json'),
    models = [],
    checks = [];
  const sources = path.resolve(out, '../../../approved-miami-clusters');
  for (const b of bs) {
    assert.equal(sha(fs.readFileSync(path.join(sources, b.parent.slice(0, 8) + '.json.gz'))), b.archive);
    assert.deepEqual(b.checks.map(v => v.cap), [60, 40, 20]);
    assert.ok(b.checks.every(v => v.above === 0));
    assert.deepEqual(b.network.unlinked, []);
    assert.ok(Math.abs(b.schedule.interventions + b.schedule.publicWay + b.schedule.retainedPlan - b.schedule.parcel) < .02);
    assert.ok(b.rooms.every(r => r.kind === 'amphitheater' || r.floors.length > 0));
    const evals = read(b.file.replace('.glb', '-evaluations.json'));
    assert.equal(evals.length, b.rooms.filter(r => r.floors.length).length);
    for (const e of evals) {
      assert.equal(e.current.published.centralized, null);
      assert.equal(e.current.refined.centralized, null);
      const review = e.current.review;
      assert.equal(sha(fs.readFileSync(path.join(out, review.file))), review.sha256);
      const mesh = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(out, review.file))));
      assert.ok(mesh.indices.length > 0);
    }
    if (b === bs[0]) assert.ok(evals.find(e => e.id === 'N018-recovery').current.measures.doubleArea >= 620);
    const {
        boundary,
        assess
      } = require('../articulation-height-review.cjs'),
      exported = elements(b.file);
    for (const band of b.bands) {
      const domain = boundary(band.contours);
      for (const part of exported) {
        if (require('./model.cjs').bounds(part.mesh).hi[1] < b.datum + band.cap + .019) continue;
        const measurement = assess(part.mesh, domain, band.cap, b.datum);
        assert.equal(measurement.highFaces, 0, b.name + ' ' + band.role + ' ' + part.id + ' exceeds the saved height after export');
      }
    }
    checks.push({
      building: b.name,
      archive: b.archive,
      height: b.checks,
      regions: b.fields.length,
      interventions: b.rooms.length,
      evaluated: evals.length,
      curatedPaths: b.paths.filter(r => r.length >= 6).length,
      partialProposals: b.paths.filter(r => !r.complete).length
    });
  }
  for (const m of [...bs, site.shared]) {
    const raw = fs.readFileSync(path.join(out, m.file));
    assert.equal(sha(raw), m.sha256);
    const load = await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), '');
    const b = new T.Box3().setFromObject(load.scene);
    assert.ok(b.max.y > b.min.y && b.max.x > b.min.x);
    let count = 0;
    load.scene.traverse(o => {
      if (o.isMesh) count += o.geometry.index.count / 3;
    });
    assert.equal(count, m.triangles);
    models.push(b);
    load.scene.traverse(o => {
      if (o.isMesh) o.geometry.dispose();
    });
  }
  for (const b of bs) {
    const name = b.name.split(' ')[0],
      buf = fs.readFileSync(path.join(out, name + '-options.glb'));
    const options = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
    const spaces = new Set();
    options.scene.traverse(o => {
      if (o.isMesh) {
        spaces.add(o.userData.space);
        o.geometry.dispose();
      }
    });
    for (const entry of read(name + '-evaluations.json').filter(e => e.optionsFile)) assert.ok(spaces.has(entry.id), 'Missing alternative ' + entry.id);
  }
  const doc = read('Campus.gltf');
  const manager = new T.LoadingManager();
  manager.setURLModifier(uri => 'data:application/octet-stream;base64,' + fs.readFileSync(path.join(out, path.basename(uri))).toString('base64'));
  const combined = await new GLTFLoader(manager).parseAsync(JSON.stringify(doc), '');
  assert.equal(combined.scene.children.length, 3);
  const bbox = new T.Box3().setFromObject(combined.scene),
    expected = models.reduce((s, b) => s.union(b), new T.Box3());
  assert.ok(expected.min.distanceTo(bbox.min) < .0001 && expected.max.distanceTo(bbox.max) < .0001);
  const contextFile = fs.readFileSync(path.resolve(out, '../../../samples/miami-waterfront.glb')),
    length = contextFile.readUInt32LE(12),
    siteGeometry = JSON.parse(contextFile.toString('utf8', 20, 20 + length));
  // Collision checking only needs the archived positions, indices and node transforms.
  siteGeometry.materials = (siteGeometry.materials ?? []).map(() => ({}));
  siteGeometry.buffers[0].uri = 'data:application/octet-stream;base64,' + contextFile.subarray(28 + length).toString('base64');
  const context = await new GLTFLoader().parseAsync(JSON.stringify(siteGeometry), '');
  context.scene.scale.setScalar(bs[0].scale);
  context.scene.updateMatrixWorld(true);
  combined.scene.scale.setScalar(1 / .3048);
  combined.scene.updateMatrixWorld(true);
  const aerial = [];
  for (const p of site.aerial) {
    let segments = 0,
      candidates = 0;
    for (let i = 1; i < p.points.length; i++) {
      const a = new T.Vector3(...p.points[i - 1]),
        b = new T.Vector3(...p.points[i]),
        n = Math.ceil(a.distanceTo(b) / 3);
      for (let j = 0; j < n; j++) {
        const box = new T.Box3().setFromPoints([a.clone().lerp(b, j / n), a.clone().lerp(b, (j + 1) / n)]).expandByScalar(.75);
        segments++;
        for (const scene of [context.scene, combined.scene]) scene.traverse(o => {
          if (!o.isMesh) return;
          const g = o.geometry;
          if (!g.boundingBox) g.computeBoundingBox();
          if (!box.intersectsBox(g.boundingBox.clone().applyMatrix4(o.matrixWorld))) return;
          candidates++;
          const inv = o.matrixWorld.clone().invert(),
            local = box.clone().applyMatrix4(inv);
          const tree = g.boundsTree ?? (g.boundsTree = new MeshBVH(g));
          assert.ok(!tree.shapecast({
            intersectsBounds: b => b.intersectsBox(local),
            intersectsTriangle: t => local.intersectsTriangle(t)
          }), 'Aerial obstruction ' + p.name + ' ' + o.name);
        });
      }
    }
    aerial.push({
      name: p.name,
      segments,
      candidates,
      collisions: 0
    });
  }
  assert.ok(site.route.complete && site.route.length > 60);
  const south = bs[1],
    room = south.rooms.find(r => r.field === 'S001'),
    probe = room.probeGeometry.find(p => p.id === 'robotics work cell'),
    api = await require('manifold-3d/manifold.js').default();
  api.setup();
  const bag = [],
    f = require('../articulation-refinement-solids.cjs').frame(api, {
      center: [1185, south.datum, -2450],
      angle: 0
    }, bag),
    body = f.prism(f.rings(probe.points), room.floors[0].level + .02, probe.height - .04),
    blocked = [];
  for (const el of elements(south.file)) {
    const b = require('./model.cjs').bounds(el.mesh);
    if (b.lo[0] > 1210 || b.hi[0] < 1161 || b.lo[2] > -2430 || b.hi[2] < -2468 || b.lo[1] > 26 || b.hi[1] < 1.67) continue;
    const v = f.clip(f.solid(el.mesh), body).volume();
    if (v > .001) blocked.push([el.id, v]);
  }
  bag.reverse().forEach(p => p.delete());
  assert.deepEqual(blocked, [], 'S001 clear work cell');
  const passage = bs[0].rooms[0].probeGeometry.find(p => p.id.includes('N008')),
    ring = passage.points[0];
  const midpoint = (a, b) => [(a[0] + b[0]) / 2, bs[0].rooms[0].floors[0].level + 5.2, (a[1] + b[1]) / 2];
  const northItems = elements(bs[0].file),
    passagePath = verifyRoutes(northItems, [{
      name: 'N001 to N008',
      kind: 'pedestrian',
      points: [midpoint(ring[1], ring[2]), midpoint(ring[0], ring[3])]
    }])[0];
  assert.ok(passagePath.complete && Math.abs(passagePath.length - passage.length) < .05, 'Full N001–N008 passage ' + JSON.stringify(passagePath));
  const corePlan=read('Schedule.json').flatMap(b=>b.schedule.map(s=>({building:b.name,elevation:s.level,percent:s.plannedCorePercent})));
  assert.equal(corePlan.length,15);
  for(const f of corePlan)assert.ok(f.percent>=20&&f.percent<=30,'Preliminary core target at '+f.building+' '+f.elevation);
  const drawings = read('Drawings.json');
  for (const d of drawings) assert.ok(fs.statSync(path.join(out, d.file)).size > 500);
  const result = {
    buildings: checks,
    plannedCorePercentByFloor: corePlan,
    measuredClearances: bs.flatMap(b=>require('./clearances.cjs').inspectClearances(api,b,elements(b.file))),
    combinedRoots: combined.scene.children.length,
    metricBounds: [bbox.min.toArray(), bbox.max.toArray()],
    aerial,
    northernPassageFeet: passagePath.length,
    sharedCourtFeet: site.route.length,
    drawings: drawings.length
  };
  fs.writeFileSync(path.join(out, 'Verification.json'), JSON.stringify(result));
  console.log(JSON.stringify(result));
}
run().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
