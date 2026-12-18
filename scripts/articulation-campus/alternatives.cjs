const fs = require('node:fs'),
  path = require('node:path');
const {
    frame
  } = require('../articulation-refinement-solids.cjs'),
  {
    out,
    writeGlb
  } = require('./model.cjs'),
  {
    design
  } = require('./interiors.cjs'),
  {
    elements
  } = require('./inspect.cjs'),
  {
    evaluate
  } = require('../articulation-refinement-evaluation.cjs');
async function run(name) {
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const m = JSON.parse(fs.readFileSync(path.join(out, name + '.json'))),
    evalFile = path.join(out, name + '-evaluations.json'),
    records = JSON.parse(fs.readFileSync(evalFile)),
    items = elements(m.file),
    comparison = [];
  for (const room of m.rooms) {
    const rec = records.find(v => v.id === room.id);
    if (!rec || room.kind === 'provisional study') continue;
    const bag = [],
      f = frame(k, {
        center: [room.ring[0][0], m.datum, room.ring[0][1]],
        angle: 0
      }, bag);
    try {
      let other,
        id = 'occupation',
        reason = 'More occupied floor at the edge of the vertical opening or closer-spaced privacy partitions.';
      if (rec.alternatives.some(v => v.id === 'occupation')) other = design(f, room, m.datum, id).parts;else {
        other = items.filter(p => p.space === room.id);
        const d = room.floors[0],
          field = f.inset(f.rings(d.rings), -1.2),
          pts = d.rings.flat(),
          xs = pts.map(p => p[0]),
          zs = pts.map(p => p[1]),
          lo = Math.min(...xs),
          hi = Math.max(...xs),
          zlo = Math.min(...zs),
          zhi = Math.max(...zs);
        let screen;
        for (const t of [.5, .35, .65, .25, .75]) {
          const x = lo + (hi - lo) * t,
            z = (zlo + zhi) * .5,
            poly = (l, h) => f.rings([[[x - .21, l], [x + .21, l], [x + .21, h], [x - .21, h]]]);
          screen = f.clip(field, f.join([poly(zlo, z - 2.75), poly(z + 2.75, zhi)]));
          if (screen.area() > 2.4) break;
        }
        if (!screen || screen.area() < .4) continue;
        other = [...other, {
          id: room.id + '/acoustic separation option',
          space: room.id,
          role: 'interior wall',
          material: 'timber',
          mesh: f.mesh(f.prism(screen, d.level, 7.5))
        }];
        id = 'acoustic';
        reason = 'A 7.5 ft acoustic screen provides privacy with a 5.5 ft central opening. The comparison measures the loss of cross-room visibility and continuous floor.';
        const union = f.union(other.filter(p => !['landscape', 'landscape deck'].includes(p.role)).map(p => f.solid(p.mesh))),
          s = evaluate(f.mesh(union), '2B-' + room.id + '-acoustic');
        rec.alternatives = [{
          id,
          published: s.published,
          refined: s.refined,
          measures: s.measures,
          sourceHash: s.sourceHash
        }];
      }
      rec.alternatives[0].description = reason;
      comparison.push(...other);
    } finally {
      bag.reverse().forEach(v => v.delete());
    }
  }
  const file = writeGlb(name + '-options', comparison, {
    kind: 'Comparison geometry in original world placement',
    base: m.sha256
  });
  for (const r of records) if (r.alternatives.length) r.optionsFile = file.file;
  fs.writeFileSync(evalFile, JSON.stringify(records));
  console.log(file.file, records.filter(r => r.alternatives.length).length + ' measured local comparisons');
}
run(process.argv[2]).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
