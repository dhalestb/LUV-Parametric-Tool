const fs = require('node:fs'),
  path = require('node:path');
const {
  parent,
  survey,
  height,
  base,
  frame
} = require('../articulation-refinement-solids.cjs');
async function audit(n) {
  const name = n ? 'Southern' : 'Northern',
    c = survey.clusters[n],
    a = parent({
      parent: c.id
    }),
    k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const bag = [],
    f = frame(k, {
      center: [1200, c.datum, n ? -2350 : -1920],
      angle: 0
    }, bag);
  const raw = f.solid(a.architecture),
    components = f.union(a.components.map(e => f.solid(e.mesh)));
  const missing = f.cut(raw, components),
    excess = f.cut(components, raw);
  const out = path.join(base, 'production-2b1/v1'),
    mesh = f.mesh(missing);
  const rec = {
    name,
    parent: c.id,
    archive: height.clusters[n].archiveSha256,
    geometry: c.hash,
    sourceTriangles: a.architecture.indices.length / 3,
    componentTriangles: a.components.reduce((s, v) => s + v.mesh.indices.length / 3, 0),
    sourceFt3: raw.volume(),
    componentUnionFt3: components.volume(),
    onlyInFinishedFt3: missing.volume(),
    onlyInComponentsFt3: excess.volume(),
    residualTriangles: mesh.indices.length / 3
  };
  if (raw.status() !== 'NoError' || missing.status() !== 'NoError' || excess.status() !== 'NoError') throw Error('Invalid source comparison');
  fs.mkdirSync(out, {
    recursive: true
  });
  fs.writeFileSync(path.join(out, name + '-source-audit.json'), JSON.stringify(rec));
  console.log(rec);
  bag.reverse().forEach(v => v.delete());
}
audit(Number(process.argv[2])).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
