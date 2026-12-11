const fs = require('node:fs'),
  path = require('node:path');
const {
  frame,
  parent,
  height,
  base
} = require('../articulation-refinement-solids.cjs');
const {
    elements
  } = require('../articulation-campus/inspect.cjs'),
  {
    out: old,
    writeGlb,
    r3
  } = require('../articulation-campus/model.cjs');
const {
    verifyRoutes
  } = require('../articulation-campus/validation.cjs'),
  {
    obj
  } = require('./build.cjs');
async function finish(name) {
  const out = path.join(base, 'production-2b1/v1'),
    rel = path.relative(old, out),
    m = JSON.parse(fs.readFileSync(path.join(out, name + '.json')));
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const h = height.clusters.find(v => v.id === m.parent),
    a = parent({
      parent: m.parent
    });
  const bag = [],
    f = frame(k, {
      center: [1200, m.datum, name === 'Northern' ? -1920 : -2350],
      angle: 0
    }, bag);
  const raw = f.solid(a.architecture);
  const pieces = elements(path.join(rel, name + '-pieces.glb'));
  const roots = elements(path.join(rel, name + '-removed.glb'));
  const removals = f.union(roots.map(e => f.solid(e.mesh)).filter(s => s.status() === 'NoError' && !s.isEmpty()));
  let shell = f.cut(raw, removals);
  for (const p of m.probes) {
    // Remove residual seam faces of the fused source in precisely the measured clear volume.
    shell = f.cut(shell, f.prism(f.rings(p.plan), p.level + .008, p.height - .008));
  }
  const candidates = m.routeCandidates ?? m.paths;
  for (const route of candidates.filter(p => /Open hall stair|Exchange court to source/.test(p.name))) {
    const air = [];
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1],
        b = route.points[i],
        n = Math.max(1, Math.ceil(Math.hypot(...b.map((s, j) => s - a[j])) / 1.25));
      for (let j = 0; j <= n; j++) {
        const p = a.map((v, k) => v + (b[k] - v) * j / n),
          radius = route.kind === 'stair' ? 1.8 : 3.25;
        const ring = require('./plan.cjs').disk(f, [p[0], p[2]], radius, 12);
        air.push(f.prism(ring, p[1] - 5.2 + .47, 6.87));
      }
    }
    // The swept body reaches around a turn and across the top landing of the original plank.
    shell = f.cut(shell, f.union(air));
  }
  for (const b of h.bands) shell = f.cut(shell, f.prism(f.inset(f.rings(b.contours), -.025), m.datum + b.cap - .003, 70));
  if (shell.status() !== 'NoError' || shell.isEmpty()) throw Error('Source subtraction failed ' + name);
  const meta = {
    generator: 'The Interface / Production 2B.1',
    parent: m.parent,
    geometry: m.sourceGeometry,
    archive: m.archive,
    datum: m.datum,
    orientation: m.orientation
  };
  const ref = {
    id: a.id,
    role: 'adapted',
    material: 'retained',
    space: name
  };
  const lifts = require('./cores.cjs').integrate(f, m, shell, pieces);
  shell = lifts.shell;
  const added = [...pieces.filter(e => e.role === 'added' || e.role === 'reconstructed'), ...lifts.elements];
  const provisional = [{
      ...ref,
      mesh: f.mesh(shell)
    }, ...added],
    gate = candidates.filter(p => p.name.includes('Exchange court to source'));
  const threshold = verifyRoutes(provisional, gate, true)[0];
  if (threshold?.failures.length) {
    // Recover the jamb at the measured obstruction in the fused perimeter wall.
    const points = threshold.failures.filter(p => p.reason === 'obstruction').map(p => p.point);
    if (points.length) {
      const xs = points.map(p => p[0] - f.s.center[0]),
        zs = points.map(p => p[2] - f.s.center[2]),
        y = points[0][1] - 5.2;
      const archived = provisional[0].mesh;
      // Test the same float precision and vertex welding used when the standalone export reopens.
      const welded = f.solid({
        positions: Float32Array.from(archived.positions),
        indices: archived.indices
      });
      for (const flank of [2.5, 4, 5.5, 7]) {
        const jamb = f.rect(Math.floor(Math.min(...xs) - flank), Math.floor(Math.min(...zs) - flank), Math.ceil(Math.max(...xs) + flank), Math.ceil(Math.max(...zs) + flank));
        const corrected = f.cut(welded, f.prism(jamb, m.datum + 1.017, 8.1)),
          mesh = f.mesh(corrected);
        const tested = verifyRoutes([{
          ...ref,
          mesh: {
            positions: Float32Array.from(mesh.positions),
            indices: mesh.indices
          }
        }, ...added], gate)[0];
        if (!tested.complete) continue;
        shell = corrected;
        m.frontageRepair = {
          points: points.length,
          rings: f.contours(jamb),
          sill: m.datum + 1.017,
          clearHeight: 8.1
        };
        break;
      }
    }
  }
  const body = {
      ...ref,
      mesh: f.mesh(shell)
    },
    final = [body, ...added];
  if (process.argv.includes('--difference-only')) {
    const saved = elements(path.join(rel, name + '.glb')).find(e => e.id === a.id).mesh;
    if (saved.positions.length !== body.mesh.positions.length || saved.indices.length !== body.mesh.indices.length || saved.indices.some((v, i) => v !== body.mesh.indices[i]) || saved.positions.some((v, i) => v !== Math.fround(body.mesh.positions[i]))) throw Error('The comparison shell differs from the published derivative');
  }
  const difference = f.cut(raw, shell);
  if (difference.status() !== 'NoError' || difference.isEmpty()) throw Error('Invalid subtraction comparison for ' + name);
  writeGlb(name + '-difference', [{
    ...ref,
    id: a.id + '/removed',
    role: 'removed',
    material: 'timber',
    mesh: f.mesh(difference)
  }], {
    ...meta,
    removedIntersectionFt3: difference.volume(),
    shellVolumeChangeFt3: raw.volume() - shell.volume()
  }, out);
  if (process.argv.includes('--difference-only')) {
    console.log(name, 'subtracted material', difference.volume(), 'ft³; net shell change', raw.volume() - shell.volume());
    bag.reverse().forEach(v => v.delete());
    return;
  }
  m.cores = lifts.core;
  m.additions = m.additions.filter(e => !e.id.includes(' / lift ')).concat(lifts.elements.map(({
    mesh,
    ...e
  }) => e));
  const glb = writeGlb(name, final, meta, out);
  obj(name, final);
  // These are analytical comparison layers; the final GLB contains the complete closed cut source.
  for (const role of ['retained', 'adapted']) writeGlb(name + '-' + role, pieces.filter(e => e.role === role), meta, out);
  m.sourceSolid = {
    volumeFt3: raw.volume(),
    finishedFt3: shell.volume(),
    removedFt3: raw.volume() - shell.volume(),
    result: 'Original fused Rule B solid minus recorded interventions',
    units: 'ft',
    status: shell.status(),
    triangleCount: body.mesh.indices.length / 3
  };
  const originals = candidates;
  m.paths = verifyRoutes(final, originals);
  m.routeCandidates = originals;
  Object.assign(m, glb);
  fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(m));
  console.log(name, m.sourceSolid, glb.triangles, 'triangles', m.paths.filter(p => p.length > 0).length, 'verified segments');
  bag.reverse().forEach(v => v.delete());
}
finish(process.argv[2]).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
