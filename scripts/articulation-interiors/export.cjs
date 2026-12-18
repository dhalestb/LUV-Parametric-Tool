const fs = require('node:fs'),
  path = require('node:path');
const {
  NodeIO
} = require('@gltf-transform/core');
const {
  mergeDocuments,
  unpartition
} = require('@gltf-transform/functions');
const {
  ALL_EXTENSIONS
} = require('@gltf-transform/extensions');
const {
  out,
  previous,
  campus,
  read,
  save,
  names,
  meshes,
  hash,
  palette,
  checkpoint
} = require('./project.cjs');
const {
  writeGlb
} = require('../articulation-campus/model.cjs');
const {
  frame
} = require('../articulation-refinement-solids.cjs');
const {
  verifyRoutes
} = require('../articulation-campus/validation.cjs');
const {
  obj
} = require('../articulation-source/build.cjs');
async function exportModels() {
  const parent = read(previous, 'Review'),
    site = read(campus, 'Site');
  const buildings = [],
    all = [],
    structural = [],
    measured = {};
  const kernel = await require('manifold-3d/manifold.js').default();
  kernel.setup();
  const meta = {
    generator: 'The Interface / Production 2B.2',
    checkpoint,
    units: 'world feet / GLB metres'
  };
  function asset(directory, file) {
    return {
      file: path.relative(campus, path.join(directory, file)).replaceAll('\\', '/'),
      sha256: hash(path.join(directory, file))
    };
  }
  for (const name of names) {
    const m = read(out, name),
      parts = meshes(out, m.file),
      bag = [];
    const f = frame(kernel, {
      center: [1200, m.datum, name === 'Northern' ? -1920 : -2350],
      angle: 0
    }, bag);
    const original = meshes(previous, name + '-original.glb');
    const envelope=parts.filter(e=>e.space==='Original gallery envelope').map(e=>f.solid(e.mesh));
    const g = f.clip(f.solid(original[0].mesh), f.union([f.solid(parts[0].mesh),...envelope]));
    if (g.status() !== 'NoError' || g.isEmpty()) throw Error('Missing retained original geometry ' + name);
    writeGlb(name + '-retained', [{
      id: name + ' / surviving original material',
      material: 'retained',
      role: 'retained',
      space: name,
      mesh: f.mesh(g)
    }], meta, out);
    bag.reverse().forEach(v => v.delete());
    obj(name, parts, out);
    const assets = {
      original: asset(previous, name + '-original.glb'),
      '2b': asset(previous, m.file),
      final: asset(out, m.file)
    };
    for (const key of ['removed', 'retained', 'adapted']) assets[key] = asset(out, name + '-' + key + '.glb');
    buildings.push({
      name,
      assets,
      polygon: m.polygon,
      scale: m.scale,
      rooms: [],
      source: m.sourceGeometry,
      components: m.sourceCount,
      adapted: m.changes.length,
      triangles: m.triangles
    });
    for (const e of parts) {
      const item = {
        ...e,
        id: name + '/' + e.id,
        space: name + '/' + e.space
      };
      all.push(item);
      if (!['walk', 'soil', 'leaf', 'canopy', 'membrane', 'frond', 'groundcover', 'clay'].includes(e.material) || e.space.startsWith(name[0] + '-')) structural.push(item);
    }
    measured[name] = read(out, name + '-measure');
  }
  all.push(...meshes(campus, site.shared.file));
  const combined = writeGlb('Campus', all, meta, out);
  writeGlb('Architecture', structural, meta, out);
  obj('Campus', all, out);
  fs.writeFileSync(path.join(out, 'Miami.mtl'), Object.entries(palette).map(([id, [hex, label]]) => {
    const rgb = [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4));
    return '# ' + label + '\nnewmtl ' + id + '\nKd ' + rgb.join(' ') + '\nd ' + (id === 'glass' ? '.42' : '1') + '\n';
  }).join('\n'));
  const series = parent.series.map(r => {
    if (r.kind === 'cinematic') return {
      ...r
    };
    const valid = r.building === 'Both' ? verifyRoutes(all, [r], true)[0] : measured[r.building].routes.find(p => p.name === r.name);
    return {
      ...r,
      ...valid,
      building: r.building
    };
  });
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const target = await io.read(path.join(out, 'Campus.glb')),
    context = await io.read(path.resolve(campus, '../../../samples/miami-waterfront.glb'));
  const scene = target.getRoot().listScenes()[0],
    other = context.getRoot().listScenes()[0],
    copy = mergeDocuments(target, context).get(other);
  const scale = .3048 * buildings[0].scale,
    root = target.createNode('Miami waterfront context').setScale([scale, scale, scale]);
  scene.addChild(root);
  for (const child of [...copy.listChildren()]) root.addChild(child);
  copy.dispose();
  target.getRoot().setDefaultScene(scene);
  await target.transform(unpartition());
  await io.write(path.join(out, 'Miami-site.glb'), target);
  save('Review', {
    version: '2B.2',
    checkpoint,
    buildings,
    series,
    landscapeRoutes:names.flatMap(name=>measured[name].routes.filter(r=>r.reconstructed && r.complete).map(r=>({
      ...r,building:name,name:name+' · '+r.name.replace('vertical-walls/','').replace('/level-1 · stepped garden ascent',' garden').replace('Upper landscaped gallery','Upper deck promenade')
    }))),
    site: {
      shared: site.shared
    },
    files: [],
    combined,
    contextScale: scale
  });
  console.log(combined.triangles, 'triangles and', series.length, 'inherited camera paths');
}
exportModels().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
