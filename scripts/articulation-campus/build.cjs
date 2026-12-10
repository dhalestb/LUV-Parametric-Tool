const fs = require('node:fs'),
  path = require('node:path');
const {
  base,
  frame,
  parent,
  index,
  height,
  survey,
  json,
  unzip,
  digest
} = require('../articulation-refinement-solids.cjs');
const {
  boundary,
  assess
} = require('../articulation-height-review.cjs');
const {
  axes,
  plan,
  routeNetwork,
  stroke,
  programs
} = require('./layout.cjs');
const {
  design,
  ground
} = require('./interiors.cjs');
const {
  out,
  bounds,
  overlaps,
  writeGlb,
  r3
} = require('./model.cjs');
const {
  verifyRoutes
} = require('./validation.cjs');
function archived(ref, root) {
  const file = path.join(base, root + '/v1', ref.file);
  if (digest(fs.readFileSync(file)) !== ref.sha256) throw Error('Derivative checksum ' + ref.file);
  return unzip(file);
}
function oldStudy(f, e, items, views) {
  const b = archived(e.baseline, e.baseline.root === '2a' ? 'production-2a' : 'production-2a1'),
    rev = archived(e, 'production-2a1'),
    form = rev.forms.find(f => f.id === e.recommended);
  const mesh = k => k === 'retained' ? b.retained ?? b.original : /^b\d+$/.test(k) ? b.parts[+k.slice(1)] : rev.pool[k];
  const materials = {
    floor: 'floor',
    circulation: 'walk',
    stair: 'stair',
    structure: 'steel',
    envelope: 'wall',
    partitions: 'timber',
    roof: 'roof',
    glazing: 'glass',
    services: 'service'
  };
  const space = e.study.id;
  items.push({
    id: space + '/retained',
    space,
    role: 'retained',
    material: 'retained',
    mesh: mesh(form.retained)
  });
  for (const p of form.parts) items.push({
    id: space + '/' + p.id,
    space,
    role: p.role,
    material: materials[p.role] ?? 'wall',
    mesh: mesh(p.mesh)
  });
  for (const v of form.validation.air.filter(a => a.rings?.[0]?.length)) {
    const ring = v.rings[0],
      avg = i => ring.reduce((s, p) => s + p[i], 0) / ring.length,
      x = avg(0),
      z = avg(1),
      angle = e.study.angle,
      dx = Math.cos(angle) * 10,
      dz = Math.sin(angle) * 10;
    views.push({
      space,
      kind: 'pedestrian',
      name: e.study.field + ' ' + v.id,
      points: [[x - dx, v.y + 5.2, z - dz], [x + dx, v.y + 5.2, z + dz]]
    });
  }
  const state = t => ({
    id: t.id,
    notes: t.notes,
    published: t.state.published,
    refined: t.state.refined,
    measures: t.state.measures
  });
  const fittings = require("./studies.cjs").furnishings(f, e, form, items, views);
  return {
    fittings,
    probeGeometry: e.study.probes,
    id: space,
    field: e.study.field,
    program: e.study.program.join(' / '),
    kind: 'provisional study',
    source: e.study.types.join(' / '),
    ring: e.scope[0],
    scope: e.scope,
    selected: form.id,
    alternatives: rev.forms.map(state),
    previous: {
      published: rev.developed.published,
      refined: rev.developed.refined,
      measures: rev.developed.measures
    },
    versions: form.state.versions,
    floors: form.floors.map((v, j) => ({
      ...v,
      id: 'level ' + (j + 1),
      area: v.gross,
      program: e.study.program.join(' / '),
      classification: 'occupied',
      aisle: null,
      core: null,
      services: null
    })),
    garden: [],
    protected: form.validation.checks,
    piers: rev.pierIds
  };
}
async function build(n) {
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const c = survey.clusters[n],
    h = height.clusters[n],
    arch = parent({
      parent: c.id
    }),
    ref = json(path.join(base, 'production-2a1/v1/index.json'));
  const entries = ref.entries.filter(e => e.study.parent === c.id),
    bag = [],
    origin = [1200, h.datum, n ? -2370 : -1910],
    f = frame(k, {
      center: origin,
      angle: 0
    }, bag);
  const items = [],
    rooms = [],
    views = [],
    cuts = [],
    cutShapes = [],
    regionShapes = [],
    regionKeys = [];
  const ownShape = (s, id) => {
    regionShapes.push(s);
    regionKeys.push(id);
  };
  function cutter(shape, from, to) {
    if (shape.isEmpty()) return;
    const solid = f.prism(shape, from, to - from),
      b = solid.boundingBox();
    cuts.push({
      solid,
      box: {
        lo: b.min.map((v, i) => v + origin[i]),
        hi: b.max.map((v, i) => v + origin[i])
      }
    });
  }
  const places = plan(f, h, c, arch, entries);
  console.log(c.name, 'fitted', places.length, places.reduce((m, s) => (m[s.kind] = (m[s.kind] || 0) + 1, m), {}));
  for (const e of entries) {
    rooms.push(oldStudy(f, e, items, views));
    const p = f.rings(e.scope);
    ownShape(p, e.study.id);
    cutter(p, h.datum - .52, h.datum + 61);
    cutShapes.push(p);
  }
  if (n) {
    const terrace = require('./observation.cjs').observation(f, rooms.find(r => r.field === 'S001'), items, views, h);
    cutShapes.push(terrace.plan);
    cutter(terrace.plan, terrace.from, h.datum + 61);
  }
  const network = routeNetwork(f, h, places, entries),
    zones = f.join(entries.map(e => f.rings(e.scope)));
  for (const s of places) {
    const p = f.rings([s.ring]);
    ownShape(p, s.id);
    cutShapes.push(p);
    cutter(p, h.datum - .52, h.datum + 61);
    const temp = [],
      g = frame(k, {
        center: origin,
        angle: 0
      }, temp);
    try {
      const d = design(g, s, h.datum);
      items.push(...d.parts);
      views.push(...d.views);
      rooms.push({
        ...s,
        programName: programs[s.program],
        floors: d.floors,
        garden: d.garden,
        air: d.air,
        roof: d.roof,
        clearances: d.clearances
      });
    } finally {
      temp.reverse().forEach(v => v.delete());
    }
  }
  const occupied = f.join(cutShapes),
    plot = f.rings([h.polygon]),
    paving = f.cut(f.clip(plot, stroke(f, network.routes.map(r => r.line), 6)), occupied);
  const plaza = {
    id: 'Public way',
    space: 'Public way',
    role: 'circulation',
    material: 'walk',
    mesh: f.mesh(f.prism(paving, h.datum + .38, .62))
  };
  items.push(plaza);
  // Short route segments get separate cutting boxes so each parent solid sees only nearby work.
  for (const r of network.routes) {
    const way = f.cut(f.clip(plot, stroke(f, [r.line], 6)), occupied);
    cutter(way, h.datum - .03, h.datum + 9.5);
  }
  const additions = require('./frontages.cjs').frontages(f, h, c, arch, plot, occupied, paving, network, items, rooms, views, cutter);
  const articulated = f.cut(f.clip(plot, f.join([occupied, ...additions])), paving);
  const retained = {
    whole: 0,
    trimmed: 0,
    removed: 0,
    piers: 0
  };
  const inherited = [];
  for (const src of arch.components) {
    const b = bounds(src.mesh),
      near = cuts.filter(c => overlaps(b, c.box));
    let mesh = src.mesh;
    if (near.length) {
      const temp = [],
        g = frame(k, {
          center: origin,
          angle: 0
        }, temp);
      try {
        const solid = g.solid(mesh);
        const rest = g.cut(solid, g.union(near.map(c => c.solid)));
        if (rest.isEmpty()) {
          retained.removed++;
          continue;
        }
        if (Math.abs(rest.volume() - solid.volume()) > .0001) {
          mesh = g.mesh(rest);
          retained.trimmed++;
        } else retained.whole++;
      } finally {
        temp.reverse().forEach(v => v.delete());
      }
    } else retained.whole++;
    if (/pier|column/.test(src.id)) retained.piers++;
    const space = 'Inherited ' + (src.id.startsWith('boundary-') ? 'flat-deep-plan-plate' : src.id.split('/')[0]);
    inherited.push({
      id: src.id,
      space,
      role: 'retained',
      material: 'retained',
      mesh
    });
  }
  items.push(...inherited);
  const checks = h.bands.map(b => ({
    role: b.role,
    cap: b.cap,
    domain: boundary(b.contours),
    shape: f.rings(b.contours),
    above: 0,
    corrected: 0
  }));
  for (const el of items) {
    const b = bounds(el.mesh);
    for (const band of checks) {
      if (b.hi[1] - h.datum <= band.cap + .019) continue;
      const v = assess(el.mesh, band.domain, band.cap, h.datum);
      if (!v.highFaces) continue;
      const temp = [],
        g = frame(k, {
          center: origin,
          angle: 0
        }, temp);
      try {
        const m = g.cut(g.solid(el.mesh), g.prism(g.inset(band.shape, .025), h.datum + band.cap - .003, 100));
        el.mesh = g.mesh(m);
        band.corrected += v.highFaces;
        band.above += assess(el.mesh, band.domain, band.cap, h.datum).highFaces;
      } finally {
        temp.reverse().forEach(v => v.delete());
      }
    }
  }
  console.log(c.name, 'cut and checked', items.length, 'elements');
  const pri = network.journeys.filter(j => places.some(s => s.id === j.id)).sort((a, b) => b.line.length - a.line.length);
  for (const j of pri) {
    const p = places.find(s => s.id === j.id);
    const axis = axes(p.x, p.z, p.angle);
    const line = [...j.line].reverse();
    line.push(axis.world(0, -p.v + 2.8));
    views.push({
      name: p.id + ' campus arrival',
      space: p.id,
      kind: 'pedestrian',
      points: line.map(([x, z]) => [x, h.datum + ground + 5.2, z])
    });
  }
  const paths = verifyRoutes(items, views);
  console.log(c.name, 'routes tested', paths.filter(p => p.length >= 6).length);
  const residual = f.cut(plot, f.join([articulated, paving])),
    residualRings = f.contours(residual);
  const fields = c.regions.map(r => {
    const [x, y, z] = r.center;
    const floor = rooms.find(s => boundary(s.scope ?? [s.ring]).inside(x, z));
    const near = places.reduce((a, s) => Math.hypot(s.x - x, s.z - z) < Math.hypot(a.x - x, a.z - z) ? s : a, places[0]);
    return {
      id: r.id,
      typology: r.typology,
      center: r.center,
      source: r.sources[0],
      area: r.area,
      purpose: floor?.id ?? 'Inherited ' + r.typology,
      nearest: near?.id,
      reason: floor ? 'In intervention footprint. Check scheduled floor elevation.' : r.covered ? 'Inherited shell or fragmented interior. Clear occupancy and access remain unverified.' : 'Retained exterior, void or geometric step. Public access is limited to measured paths.'
    };
  });
  const schedule = {
    parcel: r3(plot.area()),
    interventions: r3(articulated.area()),
    publicWay: r3(paving.area()),
    retainedPlan: r3(residual.area()),
    retainedRings: residualRings,
    wayRings: f.contours(paving)
  };
  const file = writeGlb(n ? 'Southern' : 'Northern', items, {
    parent: c.id,
    sourceGeometry: c.hash,
    units: 'mesh coordinates in original world feet; root in metres',
    datum: h.datum
  });
  const stats = {
    ...file,
    name: c.name,
    parent: c.id,
    hash: c.hash,
    archive: h.archiveSha256,
    datum: h.datum,
    scale: c.scale,
    polygon: h.polygon,
    bands: h.bands.map(({
      role,
      cap,
      contours
    }) => ({
      role,
      cap,
      contours
    })),
    retained,
    checks: checks.map(({
      role,
      cap,
      above,
      corrected
    }) => ({
      role,
      cap,
      above,
      corrected
    })),
    schedule,
    rooms,
    fields,
    network: {
      routes: network.routes,
      unlinked: network.unlinked,
      arrival: network.arrival
    },
    paths
  };
  fs.writeFileSync(path.join(out, (n ? 'Southern' : 'Northern') + '.json'), JSON.stringify(stats));
  bag.reverse().forEach(v => v.delete());
}
if (require.main === module) build(Number(process.argv[2] ?? 0)).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
module.exports = {
  build,
  archived
};
