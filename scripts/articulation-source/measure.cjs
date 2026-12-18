const fs = require('node:fs'),
  path = require('node:path'),
  T = require('three'),
  {
    MeshBVH
  } = require('three-mesh-bvh');
const {
    elements
  } = require('../articulation-campus/inspect.cjs'),
  {
    out: old,
    join,
    bounds,
    overlaps,
    r3
  } = require('../articulation-campus/model.cjs');
const {
    frame,
    survey,
    height
  } = require('../articulation-refinement-solids.cjs'),
  {
    boundary,
    assess
  } = require('../articulation-height-review.cjs');
const out = path.resolve(old, '../../production-2b1/v1'),
  load = p => JSON.parse(fs.readFileSync(path.join(out, p + '.json')));
async function measure(name) {
  const m = load(name),
    elems = elements(path.relative(old, path.join(out, name + '.glb'))),
    combined = join(elems.map(e => e.mesh)),
    g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(combined.positions, 3));
  g.setIndex(new T.Uint32BufferAttribute(combined.indices, 1));
  const bvh = new MeshBVH(g, {
      indirect: true
    }),
    down = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0));
  const domains = m.bands.map(b => ({
    ...b,
    domain: boundary(b.contours)
  }));
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const bag = [],
    f = frame(k, {
      center: [1200, m.datum, name === 'Northern' ? -1920 : -2350],
      angle: 0
    }, bag);
  const checks = domains.map(b => {
    const inside = f.inset(f.rings(b.contours), -.03),
      s = assess(combined, boundary(f.contours(inside)), b.cap, m.datum);
    return {
      region: b.role,
      cap: b.cap,
      maximum: s.max,
      highFaces: s.highFaces,
      highVertices: s.highVertices,
      tolerance: .02,
      boundaryInset: .03
    };
  });
  const ledger = m.surfaces.map((s, i) => ({
    ...s,
    order: i,
    domain: boundary(s.rings),
    support: 0,
    low: 0,
    sheltered: 0,
    open: 0,
    doubleHeight: 0
  }));
  const upward = new T.Ray(),
    angles = Array.from({
      length: 8
    }, (_, i) => new T.Vector3(Math.cos(i * Math.PI / 4), 0, Math.sin(i * Math.PI / 4)));
  const categories = {},
    segments = [];
  const core = (m.cores ?? []).filter(c => c.area).map(c => ({
    ...c,
    domain: boundary(c.rings),
    services: boundary(c.serviceRings)
  }));
  const planted = elems.filter(e => e.id.endsWith(' soil')).map(e => ({
    y: bounds(e.mesh).lo[1] - .12,
    domain: boundary(f.contours(f.project(f.solid(e.mesh))))
  }));
  for (const p of m.paths.filter(p => p.length >= 6)) for (let j = 1; j < p.points.length; j++) segments.push([p.points[j - 1], p.points[j]]);
  const inAisle = (x, z, y) => segments.some(([a, b]) => {
    if (Math.min(a[1], b[1]) - 6.3 > y || Math.max(a[1], b[1]) - 4.1 < y || x < Math.min(a[0], b[0]) - 1.6 || x > Math.max(a[0], b[0]) + 1.6 || z < Math.min(a[2], b[2]) - 1.6 || z > Math.max(a[2], b[2]) + 1.6) return false;
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t) <= 1.5;
  });
  const domain = boundary([m.polygon]),
    box = bounds(combined),
    pitch = 2,
    unclassified = {},
    levels = {};
  // One downward ray through all triangles measures support and the underside over each occupied sample.
  // Grid coordinates are stable across stages. One sample contributes to at most one purpose on a level.
  for (let x = Math.ceil(box.lo[0] / pitch) * pitch + .31; x < box.hi[0]; x += pitch) for (let z = Math.ceil(box.lo[2] / pitch) * pitch + .41; z < box.hi[2]; z += pitch) {
    if (!domain.inside(x, z)) continue;
    down.origin.set(x, box.hi[1] + 5, z);
    const hits = bvh.raycast(down, T.DoubleSide).sort((a, b) => a.distance - b.distance);
    const floors = ledger.filter(s => s.domain.inside(x, z)).sort((a, b) => b.order - a.order);
    const seen = [];
    for (const s of floors) {
      if (seen.some(y => Math.abs(y - s.level) < .30)) continue;
      seen.push(s.level);
      const hit = hits.find(p => Math.abs(p.point.y - s.level) < .23 && Math.abs(p.face.normal.y) > .83);
      if (!hit) continue;
      const y = hit.point.y,
        ceiling = hits.filter(h => h.point.y > y + .06).at(-1);
      const a = pitch * pitch,
        h = ceiling ? ceiling.point.y - y : Infinity;
      s.support += a;
      if (h < 7) s.low += a;else if (ceiling) {
        s.sheltered += a;
        if (h >= 16) s.doubleHeight += a;
      } else s.open += a;
      const row = categories[s.level] ??= {
        level: s.level,
        grossEnclosedEstimate: 0,
        netProgram: 0,
        suspendedRoom: 0,
        circulation: 0,
        openHall: 0,
        terrace: 0,
        gallery: 0,
        planting: 0,
        core: 0,
        services: 0,
        obstructed: 0,
        unresolved: 0
      };
      const shaft = core.find(c => c.levels.some(v => Math.abs(v - y) < .3) && c.domain.inside(x, z));
      if (shaft) {
        if (shaft.services.inside(x, z)) row.services += a;else row.core += a;
        continue;
      }
      if (planted.some(p => Math.abs(p.y - y) < .3 && p.domain.inside(x, z))) {
        row.planting += a;
        continue;
      }
      if (h < 7) {
        row.obstructed += a;
        continue;
      }
      if (s.category === 'enclosed suspended room') {
        row.suspendedRoom += a;
        row.grossEnclosedEstimate += a;
        continue;
      }
      if (s.category === 'protected open hall') {
        row.openHall += a;
        continue;
      }
      if (s.category.includes('performance')) {
        row.terrace += a;
        continue;
      }
      if (s.category.includes('exterior')) {
        row.gallery += a;
        continue;
      }
      let rays = 0;
      if (ceiling) {
        upward.origin.set(x, y + 4, z);
        for (const dir of angles) {
          upward.direction.copy(dir);
          if (bvh.raycastFirst(upward, T.DoubleSide, 0, 55)) rays++;
        }
      }
      const enclosed = ceiling && rays >= 6;
      if (enclosed) row.grossEnclosedEstimate += a;
      if (inAisle(x, z, y) || s.category.includes('passage') || s.category.includes('entrance')) row.circulation += a;else if (enclosed) row.netProgram += a;else row.unresolved += a;
    }
    // Report other physically supported galleries, lofts, stacks and decks separately from scheduled tenant floors.
    for (let i = 0; i < hits.length; i++) {
      const p = hits[i];
      if (p.face.normal.y < .90 || seen.some(y => Math.abs(y - p.point.y) < .5)) continue;
      const up = hits.slice(0, i).filter(v => v.point.y > p.point.y + .05).at(-1);
      if (up && up.point.y - p.point.y < 7) continue;
      const key = Math.floor((p.point.y - m.datum) / 5) * 5;
      unclassified[key] = (unclassified[key] ?? 0) + pitch * pitch;
      seen.push(p.point.y);
    }
  }
  for (const s of ledger) {
    const l = levels[s.level] ??= {
      level: s.level,
      supported: 0,
      obstructed: 0,
      coveredClear: 0,
      open: 0,
      covered16: 0
    };
    for (const [field, key] of [['supported', 'support'], ['obstructed', 'low'], ['coveredClear', 'sheltered'], ['open', 'open'], ['covered16', 'doubleHeight']]) l[field] += s[key];
  }
  const probes = [];
  for (const p of m.probes) {
    const plan = f.rings(p.plan),
      v = f.prism(plan, p.level + .03, p.height - .06),
      bb = bounds(f.mesh(v)),
      parts = [];
    for (const e of elems) {
      if (overlaps(bounds(e.mesh), bb)) {
        const inter = f.clip(v, f.solid(e.mesh));
        if (inter.volume() > .005) parts.push(inter);
      }
    }
    const vol = parts.length ? f.union(parts).volume() : 0;
    let support = 0,
      samples = 0;
    const d = boundary(p.plan);
    for (let x = bb.lo[0] + .5; x < bb.hi[0]; x++) for (let z = bb.lo[2] + .5; z < bb.hi[2]; z++) {
      if (!d.inside(x, z)) continue;
      samples++;
      down.origin.set(x, p.level + .08, z);
      const s = bvh.raycastFirst(down, T.DoubleSide, 0, .3);
      if (s && Math.abs(s.face.normal.y) > .85) support++;
    }
    probes.push({
      ...p,
      obstructionFt3: r3(vol),
      supported: support,
      samples,
      clear: vol <= .05,
      fullySupported: support === samples && samples > 0
    });
  }
  const orig = require('../articulation-refinement-solids.cjs').parent({
      parent: m.parent
    }).components,
    originalBoxes = orig.map(e => bounds(e.mesh));
  const byId = new Map(m.ledger.map(e => [e.id, e]));
  const audit = m.volumeAudit.map(v => {
    const ring = f.rings(v.scope),
      y = m.datum,
      volume = f.prism(ring, y, 60),
      bb = bounds(f.mesh(volume)),
      sources = [];
    for (const [i, e] of orig.entries()) {
      if (!overlaps(originalBoxes[i], bb)) continue;
      const yes = f.clip(f.solid(e.mesh), volume);
      if (yes.volume() > .05) sources.push(e.id);
    }
    const prior = elementsCache.filter(e => e.space === v.id);
    return {
      id: v.id,
      originalType: v.source,
      originalBoundary: v.scope,
      sourceComponents: sources,
      sourceAdapted: sources.filter(id => byId.get(id)?.operations.length),
      priorElements: prior.map(e => ({
        id: e.id,
        role: e.role,
        material: e.material
      })),
      previousMethod: v.selected ? 'Prior study and developed interventions within its study boundary' : 'Fitted footprint, new enclosing assemblies and site cut',
      newEnvelopeGeometry: prior.filter(e => /roof|glaz|envelope/.test(e.role)).length,
      onlyOriginalSuspendedRoom: m.ledger.find(e => e.id.includes('/polygonal enclosure'))?.id ?? null
    };
  });
  const landscape = ledger.filter(s => /terrace|exterior/.test(s.category));
  const actualCores = Object.values(categories).map(r => {
    const c = core.filter(s => s.levels.some(v => Math.abs(v - r.level) < .01));
    const service = c.reduce((a, v) => a + v.service, 0),
      coreArea = c.reduce((a, v) => a + v.area, 0) - service;
    return {
      level: r.level,
      coreArea: r3(coreArea),
      serviceArea: r3(service),
      planningBase: r.grossEnclosedEstimate,
      planning20: r3(r.grossEnclosedEstimate * .2),
      planning30: r3(r.grossEnclosedEstimate * .3),
      proposedReserve: 0
    };
  });
  const results = {
    name,
    checks,
    probes,
    levels: Object.values(levels).sort((a, b) => a.level - b.level),
    uses: Object.values(categories).sort((a, b) => a.level - b.level),
    actualCores,
    floorSamples: ledger.map(({
      domain,
      rings,
      ...s
    }) => s),
    unscheduledDecksByFiveFootBand: unclassified,
    landscape: {
      treadAndPromenadeFt2: landscape.reduce((s, l) => s + l.support, 0),
      planterGroups: m.additions.filter(a => a.id.endsWith(' soil')).length
    },
    audit,
    method: '2 ft world grid. Actual support within 0.23 ft of the scheduled elevation, 7 ft minimum overhead and 16 ft covered clearance. Overlapping scheduled surfaces counted once per level. Other upward decks are potential surfaces, including roofs, and carry no occupancy allocation.'
  };
  fs.writeFileSync(path.join(out, name + '-measure.json'), JSON.stringify(results));
  console.log(name, checks.map(v => [v.region, v.highFaces]), probes.map(p => [p.name, p.obstructionFt3, p.supported, p.samples]));
  bag.reverse().forEach(v => v.delete());
  g.dispose();
}
const name = process.argv[2],
  elementsCache = elements(name + '.glb');
measure(name).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
