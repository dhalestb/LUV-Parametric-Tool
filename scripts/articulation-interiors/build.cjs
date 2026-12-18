const fs = require('node:fs'),
  path = require('node:path');
const {
  frame
} = require('../articulation-refinement-solids.cjs');
const {
  bounds,
  writeGlb,
  r3
} = require('../articulation-campus/model.cjs');
const {
  stroke
} = require('../articulation-campus/layout.cjs');
const {
  out,
  previous,
  checkpoint,
  read,
  save,
  meshes,
  hash
} = require('./project.cjs');
const {
  interiors
} = require('./rooms.cjs');
const {
  gardens
} = require('./gardens.cjs');
const {
  circulation,
  secondaryLift
} = require('./circulation.cjs');
async function build(name) {
  const m = read(previous, name),
    review = read(previous, 'Review');
  if (hash(path.join(previous, m.file)) !== m.sha256) throw Error(name + ' parent model fingerprint');
  const parent = meshes(previous, m.file),
    shellEntry = parent.find(e => e.id === m.parent || e.space === name && e.role === 'adapted');
  if (!shellEntry) throw Error(name + ' missing parent shell');
  const kernel = await require('manifold-3d/manifold.js').default();
  kernel.setup();
  const memory = [],
    f = frame(kernel, {
      center: [1200, m.datum, name === 'Northern' ? -1920 : -2350],
      angle: 0
    }, memory);
  fs.mkdirSync(out, {
    recursive: true
  });
  const shell = f.solid(shellEntry.mesh),
    site = f.rings([m.polygon]),
    bands = m.bands.map(b => ({
      ...b,
      p: f.rings(b.contours)
    }));
  const records = [],
    rows = [],
    added = [],
    cutVolumes = [],
    voids = [],
    reservations = [],
    extensions = [],
    planting = [],
    limits = [],
    occupied = [];
  const protectedProbes = m.probes.map(p => ({
    plan: f.rings(p.plan),
    bottom: p.level + .075,
    top: p.level + p.height - .015
  }));
  const originalCores = m.cores.filter(c => c.area).map(c => ({
    plan: f.rings(c.rings),
    bottom: c.levels[0] + .07,
    top: c.levels.at(-1) + 7.5
  }));
  const paths = review.series.filter(r => r.kind !== 'cinematic' && (r.building === name || r.building === 'Both'));
  for (const r of paths) {
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i],
        floor = Math.min(a[1], b[1]) - 5.2;
      reservations.push({
        plan: stroke(f, [[[a[0], a[2]], [b[0], b[2]]]], 2.85),
        bottom: floor + .09,
        top: Math.max(a[1], b[1]) + 1.82
      });
    }
  }
  const inheritedWalks = reservations.slice();
  // The validated terrace runs already have stepped bearing in the parent. Join new approaches to these treads at their ends.
  const terraceBuffers = [];
  const {
    disk
  } = require('../articulation-source/plan.cjs');
  for (const route of paths.filter(r => r.name.startsWith('E · ' + name))) {
    for (let j = 1; j < route.points.length; j++) {
      const a = route.points[j - 1],
        b = route.points[j],
        ends = [a, b].map(p => [p[0], p[2]]);
      const patch = f.join([stroke(f, [ends], 4.4), ...ends.map(p => disk(f, p, 2.2))]);
      const y = Math.min(a[1], b[1]) - 6.7,
        top = Math.max(a[1], b[1]) + 2.2;
      terraceBuffers.push(f.prism(patch, y, top - y));
    }
  }
  const inheritedTerrace = f.union(terraceBuffers),
    terraceBox = bounds(f.mesh(inheritedTerrace));
  const {
    overlaps
  } = require('../articulation-campus/model.cjs');
  function preserveWalk(solid) {
    return !solid.isEmpty() && overlaps(bounds(f.mesh(solid)), terraceBox) ? f.cut(solid, inheritedTerrace) : solid;
  }
  const maskCache = new Map();
  function mask(y, h) {
    const key = [Math.round(y * 100), Math.round(h * 100), reservations.length].join('/');
    if (!maskCache.has(key)) maskCache.set(key, f.join([...protectedProbes, ...originalCores, ...reservations].filter(r => r.bottom < y + h - .01 && r.top > y + .01).map(r => r.plan)));
    return maskCache.get(key);
  }
  function withinCap(plan, y, h) {
    const solids = [];
    for (const band of bands) {
      const head = Math.min(h, m.datum + band.cap - y - .012);
      if (head <= .005) continue;
      const local = f.clip(plan, band.p);
      if (local.area() > .004) solids.push(f.prism(local, y, head));
    }
    return f.union(solids);
  }
  function emit(rec, label, mat, p, y, h, role = 'added', options = {}) {
    if (h < .003 || p.area() < .012) return;
    if (!options.passage) p = f.cut(p, mask(y, h));
    if (p.area() < .012) return;
    let solid = withinCap(p, y, h);
    if (label.startsWith('walking course')) {
      const danger = inheritedWalks.filter(r => r.bottom + .54 < y + h && r.top > y);
      for (const r of danger) {
        const cross = f.clip(p, r.plan);
        if (cross.area() > .001) solid = f.cut(solid, f.prism(cross, r.bottom + .54, r.top - r.bottom - .54));
      }
    }
    solid = preserveWalk(solid);
    if (solid.isEmpty() || solid.volume() < .00025) return;
    const id = rec.id + ' / ' + label,
      mesh = f.mesh(solid);
    added.push({
      id,
      role,
      space: rec.id,
      material: mat,
      mesh,
      source: rec.source
    });
    rows.push({
      id,
      source: rec.source,
      region: rec.id,
      sector: rec.sector,
      role,
      material: mat,
      volumeFt3: r3(solid.volume())
    });
    return mesh;
  }
  function foliage(rec, label, mesh) {
    // A two-sided leaf is a surface. Check every vertex against its inherited site height band.
    const {
      boundary
    } = require('../articulation-height-review.cjs');
    if (!bands.every(b => {
      const d = b.domain ??= boundary(b.contours);
      for (let j = 0; j < mesh.positions.length; j += 3) if (d.inside(mesh.positions[j], mesh.positions[j + 2]) && mesh.positions[j + 1] > m.datum + b.cap - .03) return false;
      return true;
    })) return;
    const id = rec.id + ' / ' + label;
    added.push({
      id,
      role: 'added',
      space: rec.id,
      material: 'frond',
      mesh,
      source: rec.source
    });
    rows.push({
      id,
      source: rec.source,
      region: rec.id,
      sector: rec.sector,
      role: 'added',
      material: 'frond'
    });
  }
  const ctx = {
    f,
    m,
    site,
    emit,
    foliage,
    occupied,
    records,
    reservations,
    extensions,
    gardens: planting,
    limits,
    obstacles: mask,
    voidsAt: (y, h = .1) => f.join([...protectedProbes, ...originalCores, ...voids].filter(r => r.bottom < y + h && r.top > y + .025).map(v => v.plan)),
    excavate: (p, y, h, id) => {
      if (p.area() > .008 && h > .015) {
        cutVolumes.push(f.prism(p, y, h));
      }
    }
  };
  const {galleryEnvelope} = require('./gallery-envelope.cjs');
  const {terracePlatforms} = require('./terrace-platforms.cjs');
  const gallery = galleryEnvelope(ctx);
  const heightCuts=bands.map(b=>({limit:m.datum+b.cap,solid:f.prism(b.p,m.datum+b.cap,90)}));
  const envelope=gallery.envelope.map(c=>{
    let body=c.body;
    for(const b of heightCuts)if(c.box.hi[1]>b.limit+.00001)body=f.cut(body,b.solid);
    return {id:c.id,role:'adapted',space:'Original gallery envelope',material:'wall',mesh:f.mesh(body)};
  }).filter(e=>e.mesh.indices.length);
  for (const cut of heightCuts) gallery.restore=f.cut(gallery.restore,cut.solid);
  ctx.exteriorStairs=require('./exterior-stairs.cjs').plan(f,m,gallery.archiveData);
  gallery.archiveData.exteriorStairs=ctx.exteriorStairs;
  circulation(ctx);
  secondaryLift(ctx);
  // The forum, stepped exchanges and fabrication cell maintain their full protected heights through the new floor and ceiling finishes.
  interiors(ctx);
  gardens(ctx);
  const terraces = terracePlatforms(ctx);
  // Use one Boolean against the inherited fused shell. Partitioning the cutter batches reduces peak mesh memory.
  const sets = [];
  for (let i = 0; i < cutVolumes.length; i += 36) sets.push(f.union(cutVolumes.slice(i, i + 36)));
  const cutter = preserveWalk(f.union(sets)),
    finished = f.cut(f.cut(shell, cutter), gallery.restore);
  if (finished.status() !== 'NoError' || finished.isEmpty()) throw Error('Invalid developed shell ' + name);
  const finishedElement = {
    ...shellEntry,
    mesh: f.mesh(finished)
  };
  const retained = parent.filter(e => e !== shellEntry);
  // Trim inherited fittings only where the reconstructed routes need body clearance. Retain intervening treads and landings.
  const routeVoids = ctx.extensions.length ? f.union(reservations.filter(r => r.bottom > .01).map(r => f.prism(r.plan, r.bottom + .57, r.top - r.bottom - .57)).filter(v => !v.isEmpty())) : null;
  const trimVoids = routeVoids && preserveWalk(routeVoids);
  const before = retained.length,
    kept = [];
  for (const e of retained) {
    if (/^linear-edge-gallery\/.* \/ (upper garden|promenade rail|rail post)/.test(e.id) ||
        /^vertical-walls\/.* \/ terrace garden/.test(e.id)) continue;
    if (routeVoids && !/stair|carriage|landing|bearing|lift shaft|plank approach|tread/.test(e.id) && !['walk', 'floor'].includes(e.material)) {
      const solid = f.solid(e.mesh);
      if (solid.status() === 'NoError' && !solid.isEmpty()) {
        const trimmed = f.cut(solid, trimVoids);
        if (trimmed.isEmpty()) continue;
        if (solid.volume() - trimmed.volume() > .015) {
          kept.push({
            ...e,
            mesh: f.mesh(trimmed)
          });
          continue;
        }
      }
    }
    kept.push(e);
  }
  const final = [finishedElement, ...envelope, ...kept, ...added],
    meta = {
      generator: 'The Interface / Production 2B.2',
      parent: m.parent,
      sourceGeometry: m.sourceGeometry,
      previous: m.sha256,
      checkpoint,
      datum: m.datum,
      units: 'world feet / GLB metres'
    };
  const glb = writeGlb(name, final, meta, out);
  // Intersect the cutter with the input shell directly so the visual evidence contains real source material.
  const removed = f.cut(f.clip(shell, cutter), gallery.restore);
  save(name+'-typology', {gallery:gallery.archiveData,terraces,
    circulation:m.surfaces.filter(s => s.category==='elevated exterior gallery')});
  writeGlb(name + '-removed', [{
    id: shellEntry.id + '/subtracted',
    role: 'removed',
    space: name,
    material: 'clay',
    mesh: f.mesh(removed)
  }], meta, out);
  writeGlb(name + '-adapted', [finishedElement,...envelope], meta, out);
  save(name, {
    ...meta,
    ...glb,
    name,
    revision:'Source roofs, partial returns and principal garden terraces',
    polygon: m.polygon,
    scale: m.scale,
    bands: m.bands,
    regions: records,
    gardens: planting,
    changes: rows,
    extensions,
    limits,
    lift: ctx.lift,
    cores: m.cores,
    sourceCount: m.sourceCount,
    archivedParts: before,
    inheritedFittings: kept.length,
    removedFt3: r3(removed.volume()),
    netShellChangeFt3: r3(shell.volume() - finished.volume() - gallery.restore.volume())
  });
  console.log(name, glb.triangles, 'triangles', records.length, 'interiors', planting.length, 'garden terraces', rows.length, 'fitted elements', r3(removed.volume()), 'ft³ subtracted', limits, Boolean(ctx.lift));
  memory.reverse().forEach(v => v.delete());
}
build(process.argv[2]).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
