const {
  out,
  read,
  meshes,
  save
} = require('./project.cjs');
const {
  bounds,
  overlaps,
  writeGlb
} = require('../articulation-campus/model.cjs');
const {
  frame
} = require('../articulation-refinement-solids.cjs');
async function breakdown(name) {
  const parent = read(out, name),
    survey = read(out, name + '-measure');
  const groups = ['retained', 'removed'].flatMap(type => meshes(out, name + '-' + type + '.glb').map(e => ({
    ...e,
    role: type
  })));
  const final = meshes(out, name + '.glb').filter(e => ['added', 'reconstructed'].includes(e.role));
  const parts = [...groups, ...final].map(e => ({
    ...e,
    box: bounds(e.mesh)
  }));
  const kernel = await require('manifold-3d/manifold.js').default();
  kernel.setup();
  const summary = [];
  for (const r of survey.regions) {
    const memory = [],
      f = frame(kernel, {
        center: [1200, parent.datum, name === 'Northern' ? -1920 : -2350],
        angle: 0
      }, memory);
    const crop = f.prism(f.rings(r.footprint), r.level - .45, r.clearHeight + 1.15),
      box = bounds(f.mesh(crop));
    const pieces = [],
      volumes = {
        retained: 0,
        removed: 0,
        reconstructed: 0,
        added: 0
      };
    for (const e of parts) {
      if (!overlaps(box, e.box) || e.material === 'frond') continue;
      const solid = f.solid(e.mesh);
      if (solid.status() !== 'NoError') continue;
      const local = f.clip(crop, solid),
        volume = local.volume();
      if (volume < .001) continue;
      pieces.push({
        ...e,
        mesh: f.mesh(local)
      });
      volumes[e.role] += volume;
    }
    const result = writeGlb(name + '-' + r.id + '-components', pieces, {
      generator: 'The Interface / Production 2B.2',
      region: r.id,
      source: r.source,
      roles: Object.keys(volumes),
      units: 'world feet / GLB metres'
    }, out);
    summary.push({
      region: r.id,
      source: r.source,
      volumes,
      ...result
    });
    memory.reverse().forEach(v => v.delete());
  }
  save(name + '-components', summary);
}
breakdown(process.argv[2]).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
