const path = require('node:path'),
  fs = require('node:fs');
const {
  out,
  writeGlb,
  readGlb,
  r3
} = require('./model.cjs');
const {
  frame
} = require('../articulation-refinement-solids.cjs');
const {
  stroke
} = require('./layout.cjs');
const {
  verifyRoutes
} = require('./validation.cjs');
const {
  elements
} = require('./inspect.cjs');
async function build() {
  const buildings = ['Northern', 'Southern'].map(n => JSON.parse(fs.readFileSync(path.join(out, n + '.json'))));
  const [a, b] = buildings.map(m => m.network.arrival),
    datum = buildings[0].datum,
    k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const bag = [],
    f = frame(k, {
      center: [a[0], datum, a[1]],
      angle: 0
    }, bag),
    parcel = f.rings([require('../../src/components/siteDevelopment/miamiParcel.json').contour.map(p => p.map(x => x * buildings[0].scale))]),
    plots = f.join(buildings.map(m => f.rings([m.polygon]))),
    ground = f.cut(parcel, plots);
  const mid = [(a[0] + b[0]) / 2 - 11, (a[1] + b[1]) / 2],
    delta = [(b[0] - a[0]) * .25, (b[1] - a[1]) * .25],
    line = [a, [a[0] + delta[0] - 5, a[1] + delta[1]], mid, [b[0] - delta[0] - 5, b[1] - delta[1]], b];
  const items = [],
    layers = [];
  function emit(id, material, p, y, h, role = 'landscape') {
    items.push({
      id,
      space: 'Exchange court',
      role,
      material,
      mesh: f.mesh(f.prism(p, y, h))
    });
  }
  const pathShape = f.clip(ground, stroke(f, [line], 8)),
    plaza = f.cut(f.clip(ground, f.rect(mid[0] - a[0] - 17, mid[1] - a[1] - 10, mid[0] - a[0] + 16, mid[1] - a[1] + 10)), pathShape);
  const r = (x, z, X, Z) => f.rings([[[x, z], [X, z], [X, Z], [x, Z]]]);
  const planted = f.clip(plaza, r(mid[0] - 16, mid[1] - 8, mid[0] - 9, mid[1] + 7)),
    gather = f.cut(plaza, planted);
  for (const [id, p, mat, klass] of [['Court approach', pathShape, 'walk', 'open promenade'], ['Innovation court', gather, 'walk', 'open gathering'], ['Rain garden', planted, 'soil', 'planted']]) {
    emit(id, mat, p, datum + .35, .65, 'landscape deck');
    layers.push({
      id,
      level: datum + 1,
      rings: f.contours(p),
      area: r3(p.area()),
      classification: klass
    });
  }
  for (let i = 0; i < 4; i++) {
    const x = mid[0] - 13,
      z = mid[1] - 5 + i * 3;
    emit('Coastal canopy stem ' + i, 'timber', r(x - .18, z - .18, x + .18, z + .18), datum + 1, 5);
    emit('Coastal canopy ' + i, 'canopy', f.rings([Array.from({
      length: 10
    }, (_, j) => [x + 1.9 * Math.cos(j * .6283), z + 1.45 * Math.sin(j * .6283)])]), datum + 6, 1.6);
  }
  emit('Timber seat', 'timber', r(mid[0] - 8.7, mid[1] - 4, mid[0] - 7.2, mid[1] + 4), datum + 1.1, 1.45);
  const shared = writeGlb('Exchange-court', items, {
    units: 'world feet with metres root',
    parent: buildings.map(m => m.parent)
  });
  const nodes = buildings.flatMap(m => elements(m.file));
  const route = verifyRoutes([...nodes, ...items], [{
    name: 'Exchange court to waterfront arrival',
    kind: 'pedestrian',
    space: 'Exchange court',
    points: line.map(([x, z]) => [x, datum + 6.2, z])
  }])[0];
  const combined = {
    asset: {
      version: '2.0',
      generator: 'Production 2B'
    },
    scenes: [{
      name: 'The Interface',
      nodes: []
    }],
    scene: 0,
    nodes: [],
    meshes: [],
    accessors: [],
    bufferViews: [],
    buffers: [],
    materials: []
  };
  for (const asset of [...buildings, shared]) {
    const {
        doc
      } = readGlb(asset.file),
      no = combined.nodes.length,
      me = combined.meshes.length,
      ac = combined.accessors.length,
      vi = combined.bufferViews.length,
      ma = combined.materials.length,
      bi = combined.buffers.length;
    const file = fs.readFileSync(path.join(out, asset.file)),
      binOffset = 28 + file.readUInt32LE(12);
    combined.buffers.push({
      uri: asset.file,
      byteLength: file.length
    });
    combined.bufferViews.push(...doc.bufferViews.map(v => ({
      ...v,
      buffer: bi,
      byteOffset: (v.byteOffset ?? 0) + binOffset
    })));
    combined.accessors.push(...doc.accessors.map(v => ({
      ...v,
      bufferView: v.bufferView + vi
    })));
    combined.materials.push(...doc.materials);
    for (const m of doc.meshes) combined.meshes.push({
      ...m,
      primitives: m.primitives.map(p => ({
        ...p,
        material: p.material + ma,
        indices: p.indices + ac,
        attributes: {
          POSITION: p.attributes.POSITION + ac
        }
      }))
    });
    combined.nodes.push(...doc.nodes.map(n => ({
      ...n,
      ...(n.mesh != null ? {
        mesh: n.mesh + me
      } : {}),
      ...(n.children ? {
        children: n.children.map(i => i + no)
      } : {})
    })));
    combined.scenes[0].nodes.push(...doc.scenes[0].nodes.map(i => i + no));
  }
  fs.writeFileSync(path.join(out, 'Campus.gltf'), JSON.stringify(combined));
  fs.writeFileSync(path.join(out, 'Site.json'), JSON.stringify({
    models: buildings.map(m => m.file),
    shared,
    layers,
    route,
    center: mid,
    aerial: [{
      name: 'A · Waterfront approach',
      kind: 'cinematic',
      points: [[1470, 170, -2420], [1460, 140, -2250], [1420, 125, -2090], [1390, 105, -1910]],
      target: [1190, 22, -2095]
    }, {
      name: 'E · Bay panorama',
      kind: 'cinematic',
      points: [[1400, 105, -1910], [1440, 155, -2040], [1510, 255, -2200], [1560, 320, -2310]],
      target: [1200, 22, -2145]
    }]
  }));
  bag.reverse().forEach(v => v.delete());
  console.log('Shared court', shared, route.length, route.complete);
}
if (require.main === module) build().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
