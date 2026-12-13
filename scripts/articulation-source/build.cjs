const fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib');
const {
  base,
  height,
  survey,
  frame,
  parent,
  digest
} = require('../articulation-refinement-solids.cjs');
const {
  bounds,
  overlaps,
  writeGlb,
  r3,
  out: previous
} = require('../articulation-campus/model.cjs');
const {
  stroke
} = require('../articulation-campus/layout.cjs');
const {
  stations,
  chains,
  ribbon,
  disk,
  polygonBox
} = require('./plan.cjs');
const out = path.join(base, 'production-2b1/v1');
const scopeName = id => id.startsWith('boundary-') ? 'flat-deep-plan-plate' : id.split('/')[0];
const sum = (list, fn) => list.reduce((s, v) => s + fn(v), 0);
const save = (name, data) => fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(data));
const checksum = m => digest(Buffer.from(JSON.stringify([m.positions, m.indices])));
function obj(name, items, directory = out) {
  const chunks = ['# Miami Innovation Exchange | Y up | world feet\n'];
  const used = new Set();
  let offset = 1;
  for (const el of items) {
    const label=el.id.replace(/\s+/g,'_');
    let group=label, copy=1;
    while(used.has(group))group=label+'.'+(++copy);
    used.add(group);
    chunks.push('o ' + group + '\nusemtl ' + el.material + '\n');
    const p = el.mesh.positions,
      ix = el.mesh.indices,
      lines = [];
    for (let i = 0; i < p.length; i += 3) lines.push('v ' + p[i] + ' ' + p[i + 1] + ' ' + p[i + 2]);
    for (let i = 0; i < ix.length; i += 3) lines.push('f ' + (ix[i] + offset) + ' ' + (ix[i + 1] + offset) + ' ' + (ix[i + 2] + offset));
    chunks.push(lines.join('\n') + '\n');
    offset += p.length / 3;
  }
  chunks.splice(1, 0, 'mtllib Miami.mtl\n');
  fs.writeFileSync(path.join(directory, name + '.obj.gz'), zlib.gzipSync(Buffer.from(chunks.join('')), {
    level: 6
  }));
}
async function build(n) {
  const c = survey.clusters[n],
    h = height.clusters.find(v => v.id === c.id),
    a = parent({
      parent: c.id
    });
  const name = n ? 'Southern' : 'Northern',
    previousModel = JSON.parse(fs.readFileSync(path.join(previous, name + '.json')));
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const bag = [],
    f = frame(k, {
      center: [1200, h.datum, n ? -2350 : -1920],
      angle: 0
    }, bag);
  const src = a.components.map(el => ({
    ...el,
    space: scopeName(el.id),
    box: bounds(el.mesh),
    role: 'retained',
    material: 'retained'
  }));
  const edits = [],
    extras = [],
    routes = [],
    surfaces = [],
    ledger = [],
    removed = [],
    before = [],
    issues = [],
    stairClear = [],
    probes = [];
  const caps = h.bands.map(b => ({
    cap: b.cap,
    region: f.rings(b.contours)
  }));
  const shape = e => f.project(f.solid(e.mesh));
  const vertical = (shape, y, t) => f.prism(shape, y, t);
  const section = (e, y) => f.own(f.own(f.solid(e.mesh).rotate([90, 0, 0])).slice(y - f.s.center[1]));
  const cut = (e, poly, y, t, why, applies) => {
    if (t <= 0 || poly.area() < .01) return;
    const solid = vertical(poly, y, t),
      box = solid.boundingBox();
    edits.push({
      solid,
      box: {
        lo: box.min.map((v, j) => v + f.s.center[j]),
        hi: box.max.map((v, j) => v + f.s.center[j])
      },
      why,
      applies: applies ?? (v => v.id === e.id)
    });
  };
  function emit(e, label, mat, poly, y, t, role = 'added') {
    if (!poly || poly.area() < .015 || t <= 0) return;
    const id = e.id + ' / ' + label;
    extras.push({
      id,
      source: e.id,
      space: e.space,
      role,
      material: mat,
      mesh: f.mesh(vertical(poly, y, t))
    });
  }
  function track(e, p, y, category, program) {
    if (p.area() < .05) return;
    surfaces.push({
      source: e.id,
      type: e.space,
      level: r3(y),
      area: r3(p.area()),
      category,
      program,
      rings: f.contours(p)
    });
  }
  function pathFor(e, label, points, y, kind = 'pedestrian') {
    if (points.length > 1) routes.push({
      space: e.space,
      source: e.id,
      name: label,
      kind,
      points: points.map(p => [p[0], y + 5.2, p[1]])
    });
  }
  function bed(e, label, poly, y, p, r) {
    emit(e, label + ' drainage', 'membrane', poly, y, .12);
    emit(e, label + ' soil', 'soil', poly, y + .12, .78);
    for (let j = 0; j < 3; j++) {
      const radius = r * (1 - j * .23);
      emit(e, label + ' planting ' + j, 'leaf', f.clip(poly, disk(f, p, radius, 9)), y + .9 + j * .48, .48);
    }
  }
  // Retain every seating riser. The planted beds occupy measured exposed horizontal treads.
  for (const e of src.filter(e => e.space === 'vertical-walls')) {
    const family = e.id.split('/').slice(0, -1).join('/');
    const top = e.box.hi[1],
      p = shape(e);
    const next = src.filter(v => v.id.startsWith(family + '/') && v.box.lo[1] < top + .15 && v.box.hi[1] > top + .05);
    const tread = f.cut(p, f.join(next.map(shape)));
    track(e, tread, top, 'open performance terrace', 'Shared performance and demonstration');
    const runs = chains(stations(f.contours(tread), 2), 2.4, 2);
    for (const [j, run] of runs.entries()) {
      if (run.length < 4) continue;
      pathFor(e, 'Garden terrace ' + e.id.split('/').at(-1) + ' · ' + j, run.map(s => s.point(.35)), top);
      for (let i = 4; i < run.length - 2; i += 8) {
        const s = run[i];
        if (s.w < 4.5) continue;
        const p = s.point(.79),
          r = Math.min(1.15, s.w * .14);
        const planter = f.clip(tread, polygonBox(f, s.ax, s.u, s.lo + s.w * .79, 4, r * 2.3));
        bed(e, 'terrace garden ' + j + '-' + i, planter, top, p, r);
        if (i % 32 === 4 && s.w > 9) {
          emit(e, 'shade tree trunk ' + j + '-' + i, 'timber', disk(f, p, .22), top + .9, 6.8);
          for (let tier = 0; tier < 3; tier++) emit(e, 'shade tree canopy ' + j + '-' + i + '-' + tier, 'canopy', disk(f, p, 2.65 - tier * .55, 10), top + 7.7 + tier * .77, .79);
        }
        if (i % 16 === 4 && s.w > 6.5) emit(e, 'terrace seat ' + j + '-' + i, 'timber', f.clip(tread, polygonBox(f, s.ax, s.u + 3, s.lo + s.w * .76, 2, 1.3)), top, 1.45);
      }
    }
  }
  const floors = src.filter(e => /contour floor$|^boundary-\d+-(ground|mezzanine)$|gallery-floor$|perimeter hall floor$/.test(e.id));
  for (const ground of src.filter(e => e.id.endsWith('/amphitheater floor'))) {
    const family = ground.id.slice(0, ground.id.lastIndexOf('/')),
      schema = src.filter(e => e.id.startsWith(family + '/')).map(e => ({
        poly: shape(e),
        y: e.box.hi[1]
      }));
    const {
      boundary
    } = require('../articulation-height-review.cjs');
    for (const a of schema) a.domain = boundary(f.contours(a.poly));
    const samples = stations(f.contours(shape(ground)), 4).flat().sort((a, b) => b.w - a.w);
    let best;
    for (const s of samples) {
      const pts = [];
      for (let d = 1.5; d < s.w - 1.5; d += .5) {
        const p = s.point(d / s.w),
          ys = schema.filter(a => a.domain.inside(...p)).map(a => a.y);
        if (!ys.length) break;
        pts.push({
          p,
          y: Math.max(...ys),
          d
        });
      }
      if (pts.length < 8) continue;
      const delta = Math.max(...pts.map(v => v.y)) - Math.min(...pts.map(v => v.y));
      if (!best || delta > best.delta) best = {
        delta,
        pts,
        s
      };
    }
    if (!best || best.delta < .5) continue;
    const {
        s,
        pts
      } = best,
      gr = shape(ground);
    for (let i = 1; i < pts.length; i++) {
      const rise = pts[i].y - pts[i - 1].y;
      if (Math.abs(rise) < .67) continue;
      const lower = rise > 0 ? pts[i - 1] : pts[i],
        y = (pts[i].y + pts[i - 1].y) / 2;
      const tread = f.clip(gr, polygonBox(f, s.ax, s.u, s.lo + lower.d + (rise > 0 ? -.35 : .35), 3.8, 1.22));
      emit(ground, 'garden half riser ' + i, 'stair', tread, lower.y, y - lower.y, 'reconstructed');
      for (const v of pts.filter(p => Math.abs(p.d - lower.d - (rise > 0 ? -.35 : .35)) < .62)) v.step = Math.max(v.step ?? v.y, y);
    }
    routes.push({
      name: family + ' · stepped garden ascent',
      kind: 'stair',
      space: ground.space,
      source: ground.id,
      points: pts.map(v => [v.p[0], (v.step ?? v.y) + 5.2, v.p[1]])
    });
  }
  for (const e of floors) {
    const p = shape(e),
      y = e.box.hi[1],
      upper = e.id.includes('/upper-'),
      hall = e.space === 'room-within-volume';
    const program = hall ? 'Open surround to suspended room' : e.space === 'flat-deep-plan-plate' ? 'Prototyping and fabrication' : upper ? 'Architecture studios and elevated pedestrian garden' : n ? 'Biotechnology collaboration and design' : 'Technology and collaborative work';
    const open = [],
      runs = chains(stations(f.contours(p)), upper ? 5 : 4);
    for (const [j, run] of runs.entries()) {
      if (run.length < 3) continue;
      const line = run.map(s => s.point(upper ? .33 : .5));
      const passage = f.clip(p, stroke(f, [line], upper ? 4 : 5.5));
      const prefix = e.id.slice(0, e.id.lastIndexOf('/'));
      const same = v => v.space === e.space && (e.space !== 'linear-edge-gallery' || v.id.startsWith(prefix + '/')) && (!hall || !v.id.includes('suspended room'));
      // Align openings with the actual plate and keep the existing roof, floor, and outer edge.
      cut(e, passage, y + .015, 7.45, 'clear a continuous passage on the original floor', same);
      pathFor(e, program + ' · ' + e.id + ' · ' + j, line, y);
      // Subdivide work bays from one existing side only. The original aisle and the other side stay continuous.
      if (!hall && !upper && run.length > 10) {
        for (let i = 6; i < run.length - 3; i += 12) {
          const s = run[i];
          if (s.w < 16) continue;
          const side = e.space === 'flat-deep-plan-plate' ? .19 : .2;
          const footprint = polygonBox(f, s.ax, s.u, s.lo + s.w * side, .34, s.w * (side * 2 - .08));
          const partition = f.clip(footprint, p);
          emit(e, 'work bay screen ' + j + '-' + i, 'timber', partition, y, 4.5);
          emit(e, 'borrowed light transom ' + j + '-' + i, 'glass', partition, y + 4.5, 2.4);
        }
      }
      if (!hall && e.space !== 'flat-deep-plan-plate') {
        for (let i = 4; i < run.length - 2; i += 9) {
          const s = run[i];
          if (s.w < 13) continue;
          const table = f.clip(p, polygonBox(f, s.ax, s.u, s.lo + s.w * (upper ? .57 : .27), 4, 1.75));
          cut(e, f.inset(table, .25), y + .02, 7, 'recover an existing work bay', same);
          emit(e, 'shared work ledge ' + j + '-' + i, 'timber', table, y + 2.5, .22);
          emit(e, 'work ledge bearing ' + j + '-' + i, 'steel', f.clip(table, polygonBox(f, s.ax, s.u, s.lo + s.w * (upper ? .57 : .27), 1, 1.65)), y, 2.5);
        }
      }
      if (upper) {
        const garden = f.clip(p, ribbon(f, run, () => .62, () => .94));
        open.push(garden);
        cut(e, garden, y + .005, 28, 'open the source upper roof and ribs above the garden', same);
        track(e, garden, y, 'elevated exterior gallery', 'Open pedestrian promenade');
        pathFor(e, 'Upper landscaped gallery ' + j, run.map(s => s.point(.73)), y);
        for (let i = 3; i < run.length - 2; i += 6) {
          const s = run[i];
          if (s.w < 12) continue;
          const bank = f.clip(garden, polygonBox(f, s.ax, s.u, s.lo + s.w * .88, 4, Math.min(2, s.w * .09)));
          bed(e, 'upper garden ' + j + '-' + i, bank, y, s.point(.88), 1.1);
        }
        const edge = f.clip(garden, stroke(f, [run.map(s => s.point(.936))], .16));
        emit(e, 'promenade rail ' + j, 'guard', edge, y + 3.3, .16);
        for (let i = 0; i < run.length; i += 2) emit(e, 'rail post ' + j + '-' + i, 'guard', f.clip(p, disk(f, run[i].point(.936), .13, 6)), y, 3.35);
      }
    }
    track(e, f.cut(p, f.join(open)), y, hall ? 'protected open hall' : 'source floor', program);
  }
  // Hollow only the actual suspended enclosure. Follow its real section and plank landing.
  for (const e of src.filter(e => e.id.endsWith('/polygonal enclosure'))) {
    const y = e.box.lo[1] + .5,
      roof = e.box.hi[1];
    const lower = section(e, y - .02),
      upper = section(e, roof - .22);
    function outside(p) {
      const positive = p.toPolygons().filter(t => t.reduce((s, q, j) => {
        const b = t[(j + 1) % t.length];
        return s + q[0] * b[1] - b[0] * q[1];
      }, 0) > 0);
      return positive.length ? f.rings(positive.map(r => r.map(([u, v]) => [u + f.s.center[0], f.s.center[2] - v]))) : p;
    }
    const cavity = f.inset(f.clip(outside(lower), outside(upper)), -.43);
    if (cavity.area() < 10) throw Error('Suspended room floor could not be recovered');
    cut(e, cavity, y, roof - y - .38, 'recover the room interior inside its measured polygonal shell');
    const ring = f.contours(cavity)[0],
      mid = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
    const supports = src.filter(v => v.id.includes('letter-edge plank'));
    if (supports.length !== 2) throw Error('Expected the two original plank bearings');
    let connected = false;
    for (const [j, s] of supports.entries()) {
      const bp = f.contours(shape(s)).flat(),
        pt = bp.sort((p, q) => Math.hypot(q[0] - mid[0], q[1] - mid[1]) - Math.hypot(p[0] - mid[0], p[1] - mid[1]))[0];
      const line = [mid, pt],
        door = stroke(f, [line], 3);
      cut(e, door, y, 7, 'open the original shell onto letter-edge bearing ' + (j + 1));
      pathFor(e, 'Suspended room and plank ' + (j + 1), line, y);
      if (connected) continue;
      const bearing = floors.find(v => v.space === e.space),
        ground = shape(bearing),
        lo = bearing.box.hi[1],
        top = s.box.hi[1],
        N = Math.ceil((top - lo) / .54);
      const length = Math.hypot(pt[0] - mid[0], pt[1] - mid[1]),
        t = [(pt[0] - mid[0]) / length, (pt[1] - mid[1]) / length],
        landing = [pt[0] - 1.6 * t[0], pt[1] - 1.6 * t[1]];
      for (const turn of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
        const dx = t[0] * Math.cos(turn) - t[1] * Math.sin(turn),
          dz = t[0] * Math.sin(turn) + t[1] * Math.cos(turn);
        const ax = require('../articulation-campus/layout.cjs').axes(...landing, Math.atan2(dz, dx));
        const foot = polygonBox(f, ax, (N + 1) / 2, 0, N + 1, 3.4);
        if (foot.area() - f.clip(ground, foot).area() > .25) continue;
        const walk = [];
        for (let i = 0; i <= N; i++) {
          const u = N - i + .5,
            base = lo + (top - lo) * i / N,
            tread = polygonBox(f, ax, u, 0, 1.015, 3.5);
          cut(bearing, polygonBox(f, ax, u, 0, 1.07, 4.6), base + .008, 7.6, 'make room for the stair to the existing plank', v => v.space === e.space && !v.id.includes('suspended room'));
          emit(s, 'plank approach tread ' + i, 'stair', tread, base - .25, .25, 'reconstructed');
          for (const v of [-1.48, 1.48]) emit(s, 'plank approach carriage ' + i + ' ' + v, 'steel', polygonBox(f, ax, u, v, 1.06, .23), base - .91, .67, 'reconstructed');
          const q = ax.world(u, 0);
          walk.push([q[0], base + 5.2, q[1]]);
        }
        emit(s, 'plank threshold', 'steel', polygonBox(f, ax, -.75, 0, 1.5, 3.5), top - .22, .22, 'reconstructed');
        walk.push([landing[0], top + 5.2, landing[1]], [mid[0], y + 5.2, mid[1]]);
        routes.push({
          name: 'Open hall stair to suspended interior',
          source: s.id,
          space: e.space,
          kind: 'stair',
          points: walk
        });
        connected = true;
        break;
      }
    }
    if (!connected) issues.push('No straight stair could approach either original bearing within the open hall.');
    track(e, cavity, y, 'enclosed suspended room', 'Private fintech project room');
  }
  // Reopen a double-height bay beneath the existing Flat-Deep roof inside each inherited study boundary.
  const plate = floors.find(e => e.space === 'flat-deep-plan-plate' && e.id.endsWith('ground'));
  if (plate) {
    for (const room of previousModel.rooms.filter(r => r.id === 'N018-recovery' || r.id === 'N072-studio')) {
      const domain = f.clip(f.inset(shape(plate), -1.2), f.rings(room.scope ?? [room.ring]));
      const run = chains(stations(f.contours(domain), 2), 7, 2)[0];
      if (!run || run.length < 4) continue;
      const span = run.slice(Math.floor(run.length * .20), Math.max(Math.floor(run.length * .20) + 4, Math.ceil(run.length * .76)));
      const court = f.clip(domain, ribbon(f, span, () => .29, () => .72)),
        y = plate.box.hi[1];
      cut(plate, court, y + .01, 17.55, 'recover covered double height inside ' + room.id, v => v.space === plate.space && !v.id.endsWith('-roof'));
      probes.push({
        name: room.id + ' covered exchange',
        source: room.id,
        level: y,
        plan: f.contours(court),
        area: court.area(),
        height: 17.55
      });
      const mezz = floors.find(e => e.id.endsWith('mezzanine'));
      const lip = f.clip(shape(mezz), f.cut(f.inset(court, .22), court));
      emit(mezz, room.id + ' overlook guard', 'guard', lip, mezz.box.hi[1], 3.4);
    }
  }
  // A stair is fitted only where both original floor plates overlap for its entire footprint.
  for (const e of floors.filter(v => v.id.includes('/upper-'))) {
    const ground = floors.find(v => v.space === e.space && v.id.includes('/lower-'));
    if (!ground) continue;
    const y = ground.box.hi[1],
      top = e.box.hi[1],
      rise = top - y,
      N = Math.ceil(rise / .56),
      half = Math.ceil(N / 2),
      going = .95,
      run = half * going;
    const shared = f.clip(shape(ground), shape(e)),
      rows = stations(f.contours(shared), 2).flat();
    let accepted = false;
    for (const row of rows.sort((a, b) => b.w - a.w)) {
      const u = row.u,
        v = (row.lo + row.hi) / 2,
        box = polygonBox(f, row.ax, u, v, run + 4.5, 8.2);
      if (box.area() - f.clip(box, shared).area() > .025) continue;
      cut(e, box, y + .01, rise + 7.3, 'recover headroom for a two-flight stair between source plates', v => v.space === e.space);
      for (let i = 0; i < N; i++) {
        const first = i < half,
          j = first ? i : N - 1 - i;
        const tread = polygonBox(f, row.ax, u - run / 2 + (j + .5) * going, v + (first ? -2 : 2), going + .015, 3.8);
        emit(e, 'switchback tread ' + i, 'stair', tread, y + rise * (i + 1) / N - .32, .32, 'reconstructed');
      }
      const landing = polygonBox(f, row.ax, u + run / 2 + .8, v, 2.4, 7.8);
      emit(e, 'switchback landing', 'stair', landing, y + rise * half / N - .35, .35, 'reconstructed');
      if (N % 2) emit(e, 'turning tread', 'stair', polygonBox(f, row.ax, u + run / 2 - going * .5, v + 2, going, 3.8), y + rise * half / N - .32, .32, 'reconstructed');
      for (let i = 0; i < N; i++) {
        const first = i < half,
          j = first ? i : N - 1 - i;
        for (const side of [-1, 1]) emit(e, 'stair carriage ' + i + '-' + side, 'steel', polygonBox(f, row.ax, u - run / 2 + (j + .5) * going, v + (first ? -2 : 2) + side * 1.66, going + .09, .24), y + rise * (i + 1) / N - 1.24, .92, 'reconstructed');
      }
      emit(e, 'upper arrival landing', 'stair', polygonBox(f, row.ax, u - run / 2 - 1.15, v + 2, 2.4, 3.8), top - .36, .36, 'reconstructed');
      stairClear.push({
        prefix: e.id,
        shape: box
      });
      const walk = [];
      for (let i = 0; i < N; i++) {
        const first = i < half,
          j = first ? i : N - 1 - i,
          [x, z] = row.ax.world(u - run / 2 + (j + .5) * going, v + (first ? -2 : 2));
        walk.push([x, y + rise * (i + 1) / N + 5.2, z]);
        if (i === half - 1) {
          for (const offset of [-2, 2]) {
            const [a, b] = row.ax.world(u + run / 2 + 1, v + offset);
            walk.push([a, y + rise * half / N + 5.2, b]);
          }
        }
      }
      routes.push({
        name: e.id + ' · stair ascent',
        source: e.id,
        space: e.space,
        kind: 'stair',
        points: walk
      });
      accepted = true;
      break;
    }
    if (!accepted) issues.push('No two-flight stair fit in ' + e.id);
  }
  // Recover public passages through the actual ground contact of the two sequential lobby systems.
  for (const type of ['compressed-sequential-lobby', 'vertical-void-lobby']) {
    const members = src.filter(e => e.space === type);
    if (!members.length) continue;
    const y = h.datum + .55,
      contacts = members.filter(e => e.box.lo[1] < y).map(e => section(e, h.datum + .12));
    const feet = f.join(contacts);
    const ribbons = chains(stations(f.contours(feet), 2), 3.6, 2);
    for (const [i, run] of ribbons.entries()) {
      const pts = run.map(s => s.point(.5)),
        mid = pts[Math.floor(pts.length / 2)];
      const e = members.find(v => mid[0] >= v.box.lo[0] && mid[0] <= v.box.hi[0] && mid[1] >= v.box.lo[2] && mid[1] <= v.box.hi[2]);
      if (!e) continue;
      const plan = f.clip(feet, stroke(f, [pts], 4.3));
      cut(e, plan, y, 7.5, 'open passage within lower letter profile', v => v.space === type);
      track(e, plan, y, 'lobby passage', type === 'vertical-void-lobby' ? 'Open atrium circulation' : 'Sequential exhibition');
      pathFor(e, 'Letter passage ' + (i + 1), pts, y);
    }
  }
  // Apply dimensional evidence from the five inherited studies directly to source solids.
  for (const room of previousModel.rooms) for (const probe of room.probeGeometry ?? []) {
    if (!probe.points?.length || !(probe.height > 0)) continue;
    const host = floors.find(v => v.space === room.source && !v.id.includes('/upper')) ?? floors[0];
    let y = host.box.hi[1];
    const p = f.rings(probe.points);
    const bearing = floors.filter(v => !v.id.includes('/upper') && !v.id.includes('mezzanine')).map(v => ({
      e: v,
      area: f.clip(p, shape(v)).area()
    })).sort((a, b) => b.area - a.area)[0];
    if (bearing && bearing.area > p.area() * .5) y = bearing.e.box.hi[1];
    probes.push({
      name: probe.id,
      source: room.id,
      level: y,
      plan: probe.points,
      area: p.area(),
      height: probe.height,
      requestedLength: probe.length
    });
    cut(host, p, y + .005, probe.height, 'preserve measured clearance · ' + probe.id, v => !v.id.includes('suspended room'));
    if (probe.route || probe.id.includes('work cell')) {
      emit(host, room.id + ' ' + probe.id + ' wearing surface', 'walk', p, y - .12, .12, 'reconstructed');
      const run = chains(stations(probe.points, 1.5), 2, 1.5)[0];
      if (run) pathFor(host, probe.id, run.map(s => s.point(.5)), y);
    }
  }
  // Integrate the saved exchange-court arrival with the nearest ground-floor aisle.
  const arrival = previousModel.network.arrival,
    patch = f.rings([h.polygon]);
  const groundRoutes = routes.filter(r => r.kind === 'pedestrian' && r.points[0][1] < h.datum + 7.5 && r.points.length >= 3);
  const doors = groundRoutes.flatMap(r => r.points.map(p => ({
    source: r.source,
    p: [p[0], p[2]]
  }))).sort((a, b) => Math.hypot(a.p[0] - arrival[0], a.p[1] - arrival[1]) - Math.hypot(b.p[0] - arrival[0], b.p[1] - arrival[1]));
  if (doors[0]) {
    const door = doors.find(d => Math.hypot(d.p[0] - arrival[0], d.p[1] - arrival[1]) >= 11) ?? doors[0],
      host = src.find(v => v.id === door.source);
    const line = require('./plan.cjs').insidePath(f.contours(f.inset(patch, -3.3)), arrival, door.p),
      deck = stroke(f, [line], 5.5),
      y = h.datum + 1;
    cut(host, f.inset(deck, .18), y - .23, 8.7, 'cut the threshold at the exchange court', v => !v.id.includes('suspended room'));
    emit(host, 'exchange court threshold', 'walk', deck, y - .22, .22, 'reconstructed');
    track(host, deck, y, 'site entrance', 'Shared exchange court');
    pathFor(host, 'Exchange court to source floor', line, y);
    probes.push({
      name: 'Court threshold',
      source: host.id,
      level: y,
      plan: f.contours(deck),
      area: deck.area(),
      height: 8.5
    });
  }
  for (let j = extras.length - 1; j >= 0; j--) {
    const e = extras[j];
    if (e.role !== 'added') continue;
    const clear = stairClear.filter(s => s.prefix === e.source);
    if (!clear.length) continue;
    const m = f.solid(e.mesh),
      p = f.cut(m, vertical(f.join(clear.map(s => s.shape)), h.datum, 61));
    if (p.isEmpty()) extras.splice(j, 1);else if (p.volume() < m.volume() - .001) e.mesh = f.mesh(p);
  }
  for (let i = extras.length - 1; i >= 0; i--) {
    const e = extras[i];
    if (e.role !== 'added') continue;
    let s = f.solid(e.mesh),
      vol = s.volume();
    for (const p of probes) {
      const box = bounds(e.mesh);
      if (box.hi[1] <= p.level + .025 || box.lo[1] >= p.level + p.height) continue;
      s = f.cut(s, vertical(f.rings(p.plan), p.level + .015, p.height - .015));
    }
    if (s.isEmpty()) extras.splice(i, 1);else if (s.volume() < vol - .001) e.mesh = f.mesh(s);
  }
  // Constrain the derivative to the interior of each original height region using its own datum.
  for (const band of caps) cut(src[0], f.inset(band.region, -.025), h.datum + band.cap - .001, 100, 'trim inherited height-region crossing', () => true);
  const output = [];
  for (const e of src) {
    const candidates = edits.filter(op => op.applies(e) && overlaps(e.box, op.box));
    const rec = {
      id: e.id,
      typology: e.space,
      sources: e.sources,
      original: checksum(e.mesh),
      operations: [],
      removedFt3: 0
    };
    if (candidates.length) {
      const orig = f.solid(e.mesh);
      let current = orig;
      for (const op of candidates) {
        const part = f.clip(current, op.solid),
          volume = part.volume();
        if (volume > .003) {
          removed.push({
            id: e.id + ' / ' + op.why,
            space: e.space,
            role: 'removed',
            material: 'timber',
            mesh: f.mesh(part)
          });
          current = f.cut(current, op.solid);
          rec.operations.push(op.why);
          rec.removedFt3 += volume;
        }
      }
      if (current !== orig) {
        before.push(e);
        if (current.status() !== 'NoError') throw Error('Invalid subtraction ' + e.id);
        if (!current.isEmpty() && current.volume() > .001) output.push({
          ...e,
          role: 'adapted',
          material: 'wall',
          mesh: f.mesh(current)
        });
        rec.removedFt3 = r3(rec.removedFt3);
        ledger.push(rec);
        continue;
      }
    }
    output.push(e);
    ledger.push(rec);
  }
  output.push(...extras);
  const meta = {
    generator: 'The Interface / Production 2B.1',
    archive: h.archiveSha256,
    sourceGeometry: c.hash,
    parent: c.id,
    units: 'world feet, metres at glTF root',
    datum: h.datum,
    placement: c.placement,
    orientation: c.orientationHash
  };
  const glb = writeGlb(name + '-pieces', output, meta, out);
  writeGlb(name + '-removed', removed, meta, out);
  writeGlb(name + '-original', [{
    id: a.id,
    space: name,
    role: 'retained',
    material: 'retained',
    mesh: a.architecture
  }], meta, out);
  const paths = routes;
  const volumeAudit = previousModel.rooms.map(r => ({
    id: r.id,
    source: r.source,
    selected: r.selected,
    scope: r.scope ?? [r.ring],
    floors: r.floors.map(v => ({
      level: v.level,
      area: v.area,
      rings: v.rings
    })),
    method: r.selected ? 'Inherited alternative or site field; see recorded floor boundary and previous source record' : 'Site field',
    previous: r.previous,
    probes: r.probeGeometry
  }));
  save(name, {
    ...glb,
    ...meta,
    name,
    scale: c.scale,
    polygon: h.polygon,
    bands: h.bands.map(b => ({
      role: b.role,
      cap: b.cap,
      contours: b.contours
    })),
    members: a.provenance.members,
    regions: c.regions.map(({
      id,
      typology,
      condition,
      center,
      area,
      sources
    }) => ({
      id,
      typology,
      condition,
      center,
      area,
      sources
    })),
    probes,
    ledger,
    additions: extras.map(({
      id,
      source,
      space,
      role,
      material
    }) => ({
      id,
      source,
      space,
      role,
      material
    })),
    surfaces,
    paths,
    issues,
    volumeAudit,
    baselineTriangles: sum(src, e => e.mesh.indices.length / 3),
    sourceCount: src.length,
    removedFt3: r3(sum(ledger, v => v.removedFt3))
  });
  console.log(name, glb.triangles, 'triangles;', before.length, 'adapted;', extras.length, 'additions;', paths.filter(p => p.length).length, 'walks;', issues);
  bag.reverse().forEach(obj => obj.delete());
}
if (require.main === module) {
  fs.mkdirSync(out, {
    recursive: true
  });
  const {
    palette
  } = require('../articulation-campus/model.cjs');
  fs.writeFileSync(path.join(out, 'Miami.mtl'), Object.entries(palette).map(([id, [hex]]) => 'newmtl ' + id + '\nKd ' + hex.slice(1).match(/../g).map(h => (parseInt(h, 16) / 255).toFixed(4)).join(' ') + '\nd ' + (id === 'glass' ? '.42' : '1')).join('\n'));
  build(Number(process.argv[2] ?? 0)).catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
}
module.exports = {
  out,
  obj
};
