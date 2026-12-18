const fs = require('node:fs'),
  path = require('node:path');
const {
  out,
  join
} = require('./model.cjs');
const {
  elements
} = require('./inspect.cjs');
const {
  frame
} = require('../articulation-refinement-solids.cjs');
const {
  evaluate
} = require('../articulation-refinement-evaluation.cjs');
const {
  design
} = require('./interiors.cjs');
async function run(name) {
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const model = JSON.parse(fs.readFileSync(path.join(out, name + '.json'))),
    items = elements(model.file),
    rows = [];
  for (const room of model.rooms.filter(r => r.floors.length)) {
    const bag = [],
      center = [room.ring[0][0], model.datum, room.ring[0][1]],
      f = frame(k, {
        center,
        angle: 0
      }, bag);
    function state(parts, id) {
      const a = parts.filter(p => !['landscape', 'landscape deck'].includes(p.role));
      // Keep the approved local evaluation boundary. Exposed garden meshes are independently scheduled.
      const body = f.union(a.map(p => f.solid(p.mesh)));
      if (body.isEmpty()) throw Error('No evaluable solid for ' + id);
      const mesh = f.mesh(body),
        st = evaluate(mesh, id);
      let review;
      if (!id.endsWith('-occupation')) {
        const file = 'review/' + room.id + '.json.gz',
          bytes = require('node:zlib').gzipSync(JSON.stringify({
            positions: mesh.positions,
            indices: mesh.indices
          }));
        fs.mkdirSync(path.join(out, 'review'), {
          recursive: true
        });
        fs.writeFileSync(path.join(out, file), bytes);
        review = {
          file,
          sha256: require('node:crypto').createHash('sha256').update(bytes).digest('hex')
        };
      }
      return {
        published: st.published,
        refined: st.refined,
        measures: st.measures,
        versions: st.versions,
        sourceHash: st.sourceHash,
        review,
        floors: st.floors.map(f => ({
          level: f.level,
          area: f.area,
          status: f.status,
          reachableConfirmed: null
        }))
      };
    }
    try {
      const current = state(items.filter(p => p.space === room.id), '2B-' + room.id);
      const alternatives = room.kind === 'wing' && (room.floors.length > 1 || ['finance', 'bio'].includes(room.program)) ? [{
        id: 'occupation',
        ...state(design(f, room, model.datum, 'occupation').parts, '2B-' + room.id + '-occupation')
      }] : [];
      rows.push({
        id: room.id,
        current,
        alternatives
      });
      console.log(room.id, Math.round(current.measures.doubleArea ?? 0));
    } finally {
      bag.reverse().forEach(v => v.delete());
    }
  }
  fs.writeFileSync(path.join(out, name + '-evaluations.json'), JSON.stringify(rows));
}
if (require.main === module) run(process.argv[2]).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
