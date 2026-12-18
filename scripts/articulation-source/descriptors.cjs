const fs = require('node:fs'),
  path = require('node:path');
const {
  join,
  out: old,
  bounds,
  overlaps
} = require('../articulation-campus/model.cjs');
const {
  elements
} = require('../articulation-campus/inspect.cjs');
const {
  evaluate
} = require('../articulation-refinement-evaluation.cjs');
const {
  frame,
  index,
  readStudy
} = require('../articulation-refinement-solids.cjs');
const out = path.resolve(old, '../../production-2b1/v1');
async function run(name, stage, scope) {
  const id = name + '-' + stage;
  const model = JSON.parse(fs.readFileSync(path.join(out, name + '.json')));
  const modelFile = path.join(out, name + (stage === 'original' ? '-original' : '') + '.glb');
  const assetSha256 = require('../articulation-refinement-solids.cjs').digest(fs.readFileSync(modelFile));
  const parts = elements(path.relative(old, modelFile));
  const whole = scope === 'whole',
    rec = [];
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const previous = JSON.parse(fs.readFileSync(path.join(old, name + '.json')));
  const studies = previous.rooms.filter(r => r.selected || r.id.includes('recovery'));
  for (const room of whole ? [null] : studies) {
    const bag = [];
    let mesh;
    try {
      if (!room) {
        mesh = join(parts.map(e => e.mesh));
      } else {
        const inherited = index.studies.find(s => s.field === room.field && s.parent === model.parent);
        const rings = inherited ? readStudy(inherited).scope : room.scope ?? [room.ring];
        const f = frame(k, {
          center: [rings[0][0][0], model.datum, rings[0][0][1]],
          angle: 0
        }, bag);
        const crop = f.prism(f.rings(rings), model.datum - .3, 61),
          box = bounds(f.mesh(crop)),
          pieces = [];
        for (const p of parts) {
          if (!overlaps(bounds(p.mesh), box)) continue;
          const s = f.clip(crop, f.solid(p.mesh));
          if (!s.isEmpty() && s.volume() > .002) pieces.push(s);
        }
        if (!pieces.length) throw Error('Missing study geometry ' + room.id);
        mesh = f.mesh(f.union(pieces));
      }
      const key = room?.id ?? name;
      const {
        published,
        refined,
        measures,
        versions,
        sourceHash,
        floors
      } = evaluate(mesh, id + '-' + key);
      rec.push({
        id: key,
        stage,
        assetSha256,
        published,
        refined,
        measures,
        versions,
        sourceHash,
        floors
      });
      console.log(id, key, JSON.stringify(measures));
    } finally {
      bag.reverse().forEach(v => v.delete());
    }
  }
  fs.writeFileSync(path.join(out, id + '-' + scope + '.json'), JSON.stringify(rec));
}
run(...process.argv.slice(2)).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
