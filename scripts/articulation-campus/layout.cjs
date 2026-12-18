const {
  boundary
} = require('../articulation-height-review.cjs');
const {
  r3
} = require('./model.cjs');
const programs = {
  tech: 'Technology & software',
  finance: 'Finance & fintech',
  bio: 'Biotechnology & healthcare',
  design: 'Architecture & design',
  shop: 'Manufacturing & robotics',
  shared: 'Shared innovation infrastructure'
};
const profile = {
  tech: [4, 5, 5, 5, 4],
  finance: [2, 3, 3, 2, 5],
  bio: [2, 2, 3, 2, 2],
  design: [4, 5, 4, 4, 3],
  shop: [5, 4, 4, 2, 2],
  shared: [4, 5, 5, 5, 4]
};
function planPoints(u, v) {
  return [[-u + 2, -v], [u - 4, -v], [u, -v + 4], [u, v - 3], [u - 3, v], [-u + 2, v], [-u, v - 3], [-u, -v + 2]];
}
function axes(x, z, angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return {
    world: (u, v) => [x + c * u - s * v, z + s * u + c * v],
    local: (a, b) => [(a - x) * c + (b - z) * s, -(a - x) * s + (b - z) * c]
  };
}
const mean = (points, j) => points.reduce((n, p) => n + p[j], 0) / points.length;
function direction(points) {
  const x = mean(points, 0),
    z = mean(points, 1);
  let xx = 0,
    zz = 0,
    xz = 0;
  for (const p of points) {
    xx += (p[0] - x) ** 2;
    zz += (p[1] - z) ** 2;
    xz += (p[0] - x) * (p[1] - z);
  }
  return .5 * Math.atan2(2 * xz, xx - zz);
}
function plan(f, h, c, arch, entries) {
  const polygon = f.rings([h.polygon]),
    allowed = f.inset(polygon, -1.4),
    bands = h.bands.map(b => ({
      ...b,
      shape: f.rings(b.contours)
    }));
  const occupied = entries.map(e => f.inset(f.rings(e.scope), 2)),
    spaces = [];
  const nearest = (x, z, regs = c.regions) => regs.reduce((a, r) => Math.hypot(r.center[0] - x, r.center[2] - z) < Math.hypot(a.center[0] - x, a.center[2] - z) ? r : a, regs[0]);
  const contains = boundary([h.polygon]);
  const types = c.typologies.map(t => t.id);
  const layers = arch.planLayers.filter(l => l.top <= 8 || /upper-0.*contour floor/.test(l.name)).map(l => ({
    id: l.typology,
    domain: boundary(l.contours)
  }));
  function install(x, z, angle, u, v, kind, source, typology, program) {
    const a = axes(x, z, angle),
      ring = planPoints(u, v).map(p => a.world(...p)),
      shape = f.rings([ring]);
    const passage = f.inset(shape, 8);
    if (f.cut(passage, allowed).area() > .005 || occupied.some(p => f.clip(p, passage).area() > .005)) return false;
    const caps = bands.filter(b => f.clip(b.shape, shape).area() > .002).map(b => b.cap);
    if (!caps.length) return false;
    const id = c.name[0] + '-' + String(spaces.length + 1).padStart(2, '0');
    const region = nearest(x, z),
      cap = Math.min(...caps);
    if (kind === 'promenade' && cap < 35) return false;
    occupied.push(shape);
    spaces.push({
      id,
      x,
      z,
      u,
      v,
      angle,
      kind,
      source,
      typology,
      program,
      cap,
      region: region.id,
      priority: profile[program],
      ring,
      entry: a.world(0, -v),
      outside: a.world(0, -v - 4.2)
    });
    return true;
  }
  // Anchor gardens to saved seating segments and upper gallery plates before allocating tenant suites.
  for (const kind of ['promenade', 'amphitheater']) {
    const ls = arch.planLayers.filter(l => kind === 'promenade' ? /upper-0.*contour floor/.test(l.name) : /seating terrace [246]$/.test(l.name));
    for (const l of ls) {
      if (spaces.filter(g => g.kind === kind).length >= (kind === 'amphitheater' ? 3 : 2)) break;
      for (const points of [...l.contours].sort((a, b) => b.length - a.length)) {
        if (points.length < 4) continue;
        const ang = direction(points),
          x = mean(points, 0),
          z = mean(points, 1),
          axis = axes(x, z, ang);
        let found = false;
        for (const side of [0, -9, 9, -17, 17]) {
          for (const shift of [0, -12, 12, -22, 22, -32, 32]) {
            const [px, pz] = axis.world(shift, side);
            if (!boundary(l.contours).inside(px, pz) && kind === 'promenade') continue;
            if (install(px, pz, ang, kind === 'promenade' ? 18 : 16, kind === 'promenade' ? 10 : 9, kind, l.name, l.typology, 'shared')) {
              found = true;
              break;
            }
          }
          if (found) break;
        }
        if (found) break;
      }
    }
  }
  // Rank fitting positions by actual source adjacency. Smaller footprints recover edge and leftover pockets.
  const ext = h.polygon.map(p => p[1]),
    xmin = Math.min(...h.polygon.map(p => p[0])),
    xmax = Math.max(...h.polygon.map(p => p[0])),
    zmin = Math.min(...ext),
    zmax = Math.max(...ext);
  for (const [u, v, step] of [[25, 16, 18], [19, 12, 13], [15, 10, 10]]) {
    for (let z = zmin + 13; z < zmax - 8; z += step) for (let x = xmin + 12; x < xmax - 8; x += step) {
      if (!contains.inside(x, z)) continue;
      if (spaces.some(q => Math.hypot(q.x - x, q.z - z) < Math.min(q.v, q.u) + v + 3)) continue;
      const r = nearest(x, z),
        t = layers.find(l => l.domain.inside(x, z))?.id ?? r.typology;
      const normalized = (z - zmin) / (zmax - zmin);
      let program;
      if (c.name.startsWith('Northern')) program = t === 'linear-edge-gallery' ? normalized < .50 ? 'finance' : 'tech' : t === 'flat-deep-plan-plate' ? 'design' : t === 'room-within-volume' ? 'finance' : 'tech';else program = t === 'linear-edge-gallery' ? 'shop' : t === 'vertical-void-lobby' ? 'bio' : t === 'compressed-sequential-lobby' ? normalized > .63 ? 'finance' : 'bio' : t === 'linear-gallery-lobby' ? 'design' : 'shared';
      const ang = (r.angle || 0) * Math.PI / 180;
      for (const rot of [ang, ang + Math.PI / 2]) if (install(x, z, rot, u, v, 'wing', r.sources[0] ?? t, types.includes(t) ? t : r.typology, program)) break;
    }
  }
  return spaces;
}
function routeNetwork(f, h, spaces, entries) {
  const inside = boundary([h.polygon]),
    obstacles = [...spaces.map(s => [s.ring]), ...entries.map(e => e.scope)];
  const blocked = obstacles.map(r => boundary(f.contours(f.inset(f.rings(r), 3.2))));
  const step = 2,
    cells = new Map(),
    key = (x, z) => x + ',' + z,
    pts = h.polygon,
    minX = Math.min(...pts.map(p => p[0])),
    maxX = Math.max(...pts.map(p => p[0])),
    minZ = Math.min(...pts.map(p => p[1])),
    maxZ = Math.max(...pts.map(p => p[1]));
  for (let i = Math.floor(minX / step); i <= maxX / step; i++) for (let j = Math.floor(minZ / step); j <= maxZ / step; j++) {
    const x = i * step,
      z = j * step;
    if (inside.inside(x, z) && !blocked.some(d => d.inside(x, z))) cells.set(key(i, j), [i, j]);
  }
  const near = p => {
    let best = null,
      dist = Infinity;
    for (const [k, [x, z]] of cells) {
      const d = Math.hypot(x * step - p[0], z * step - p[1]);
      if (d < dist) {
        best = k;
        dist = d;
      }
    }
    return best;
  };
  // Campus entry is on the boundary facing the other building.
  const north = h.name.startsWith('Northern'),
    components = [],
    seen = new Set();
  for (const k of cells.keys()) {
    if (seen.has(k)) continue;
    const q = [k];
    seen.add(k);
    for (let i = 0; i < q.length; i++) {
      const [x, z] = cells.get(q[i]);
      for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const n = key(x + a, z + b);
        if (cells.has(n) && !seen.has(n)) {
          seen.add(n);
          q.push(n);
        }
      }
    }
    components.push(q);
  }
  const main = new Set(components.sort((a, b) => b.length - a.length)[0]);
  let arrival = null,
    score = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5);
    for (let j = 0; j < n; j++) {
      const p = a.map((x, k) => x + (b[k] - x) * j / n),
        s = north ? p[1] : -p[1];
      if (s >= score) continue;
      const cell = near(p);
      if (main.has(cell) && Math.hypot(...cells.get(cell).map((v, k) => v * step - p[k])) < 4) {
        arrival = p;
        score = s;
      }
    }
  }
  if (!arrival) throw Error('No reachable site entrance');
  const trunk = new Set([near(arrival)]),
    towardGate = new Map(),
    routes = [],
    journeys = [],
    unlinked = [];
  function add(id, point, end) {
    const start = near(point);
    if (!start) return;
    let queue = [start],
      prev = new Map([[start, null]]),
      hit = null;
    for (let i = 0; i < queue.length && !hit; i++) {
      const k = queue[i];
      if (trunk.has(k)) {
        hit = k;
        break;
      }
      const [x, z] = cells.get(k);
      for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const n = key(x + a, z + b);
        if (cells.has(n) && !prev.has(n)) {
          prev.set(n, k);
          queue.push(n);
        }
      }
    }
    if (!hit) {
      unlinked.push(id);
      return;
    }
    const path = [];
    let onward = hit;
    for (let k = hit; k != null; k = prev.get(k)) {
      if (k !== hit) towardGate.set(k, onward);
      onward = k;
      trunk.add(k);
      path.push(cells.get(k).map(n => n * step));
    }
    path.reverse();
    const chain = [];
    for (let k = start; k != null; k = towardGate.get(k)) chain.push(cells.get(k).map(n => n * step));
    journeys.push({
      id,
      line: [end, point, ...chain, arrival]
    });
    const full = [end, point, ...path],
      line = [];
    for (const p of full) {
      const a = line.at(-2),
        b = line.at(-1);
      if (b && Math.hypot(p[0] - b[0], p[1] - b[1]) < .001) continue;
      if (a && b && (b[0] - a[0]) * (p[1] - b[1]) === (b[1] - a[1]) * (p[0] - b[0]) && (b[0] - a[0]) * (p[0] - b[0]) + (b[1] - a[1]) * (p[1] - b[1]) >= 0) line.pop();
      line.push(p.map(r3));
    }
    if (line.length >= 2) routes.push({
      id,
      line
    });
  }
  for (const s of spaces) add(s.id, s.outside, s.entry);
  for (const e of entries) {
    const ring = e.scope[0],
      target = e.study.routeEnds?.at(-1) ?? [e.study.center[0], e.study.center[2]];
    let best = null,
      dist = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i],
        q = ring[(i + 1) % ring.length],
        m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const d = Math.hypot(m[0] - target[0], m[1] - target[1]);
      if (d < dist) {
        best = m;
        dist = d;
      }
    }
    if (best) add(e.study.id, best, best);
  }
  const gate = cells.get(near(arrival)).map(v => v * step);
  routes.push({
    id: 'entrance',
    line: [arrival, gate]
  });
  return {
    routes,
    arrival,
    unlinked,
    journeys
  };
}
function stroke(f, lines, width) {
  const polys = [];
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const [x, z] = line[i],
        w = width / 2;
      polys.push(f.rings([[[x - w, z - w], [x + w, z - w], [x + w, z + w], [x - w, z + w]]]));
      if (i === 0) continue;
      const [a, b] = line[i - 1],
        length = Math.hypot(x - a, z - b);
      if (length < .001) continue;
      const dx = (b - z) * w / length,
        dz = (x - a) * w / length;
      polys.push(f.rings([[[a + dx, b + dz], [x + dx, z + dz], [x - dx, z - dz], [a - dx, b - dz]]]));
    }
  }
  return f.join(polys);
}
module.exports = {
  plan,
  axes,
  routeNetwork,
  stroke,
  programs,
  profile
};
