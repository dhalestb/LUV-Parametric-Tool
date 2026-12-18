const fs = require('node:fs'),
  path = require('node:path');
const {
  out,
  previous,
  read,
  save,
  meshes,
  hash
} = require('./project.cjs');
const {
  frame
} = require('../articulation-refinement-solids.cjs');
const {
  join,
  bounds,
  overlaps
} = require('../articulation-campus/model.cjs');
const {
  evaluate
} = require('../articulation-refinement-evaluation.cjs');
async function evaluateBuilding(name, stage, scope) {
  const folder = stage === 'previous' ? previous : out,
    m = read(out, name);
  const items = meshes(folder, name + '.glb'),
    sha = hash(path.join(folder, name + '.glb'));
  const file = name + '-' + stage + '-' + scope,
    results = fs.existsSync(path.join(out, file + '.json')) ? read(out, file).filter(r => r.assetSha256 === sha) : [];
  if (scope === 'whole' && stage === 'previous') {
    save(file, read(previous, name + '-final-whole'));
    return;
  }
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const inputs = items.map(e => ({
    ...e,
    box: bounds(e.mesh)
  }));
  for (const region of scope === 'whole' ? [null] : m.regions) {
    const id = region?.id ?? name;
    if (results.some(r => r.id === id)) continue;
    const memory = [];
    let mesh;
    try {
      if (!region) mesh = join(items.map(e => e.mesh));else {
        const f = frame(k, {
          center: [1200, m.datum, name === 'Northern' ? -1920 : -2350],
          angle: 0
        }, memory);
        const y = region.level - .45;
        const crop = f.prism(f.rings(region.footprint), y, region.clearHeight + 1.7),
          box = bounds(f.mesh(crop)),
          list = [];
        for (const e of inputs) {
          if (!overlaps(box, e.box) || e.material === 'frond') continue;
          const input = f.solid(e.mesh);
          if (input.status() !== 'NoError') continue;
          const piece = f.clip(crop, input);
          if (!piece.isEmpty() && piece.volume() > .001) list.push(f.mesh(piece));
        }
        if (!list.length) throw Error('Empty region ' + id);
        mesh = join(list);
      }
      const result = evaluate(mesh, name + '-' + stage + '-' + id);
      const {
        published,
        refined,
        measures,
        versions,
        sourceHash,
        floors
      } = result;
      results.push({
        id,
        stage,
        assetSha256: sha,
        published,
        refined,
        measures,
        versions,
        sourceHash,
        floors
      });
      if (hash(path.join(folder, name+'.glb')) !== sha) throw Error('Model changed during descriptor evaluation: '+name);
      save(file, results);
      console.log(name, stage, id, measures.verifiedFloor, measures.doubleArea);
    } finally {
      memory.reverse().forEach(o => o.delete());
    }
  }
}
evaluateBuilding(...process.argv.slice(2)).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
