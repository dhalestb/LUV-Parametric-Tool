const {
  bounds,
  overlaps
} = require('./model.cjs');
const {
  axes
} = require('./layout.cjs');
// Retain the reviewed derivative; site the fit-out on verified floor faces outside protected air probes.
function furnishings(f, e, form, parts, views) {
  const s = e.study,
    space = s.id,
    axis = axes(s.center[0], s.center[2], s.angle),
    targets = s.probes ?? [],
    solids = parts.filter(p => p.space === space).map(p => ({
      ...p,
      bb: bounds(p.mesh)
    }));
  const protectedPlan = f.join(targets.filter(p => !p.route && /robotics|forum gathering/i.test(p.id)).map(p => f.rings(p.points)));
  const result = [],
    add = (id, p, y, h, material) => parts.push({
      id: space + '/' + id,
      role: 'interior fittings',
      space,
      material,
      mesh: f.mesh(f.prism(p, y, h))
    });
  const choices = {
    shop: 'engineering inspection bench',
    studio: 'material review bench',
    suite: 'controlled preparation counter',
    recovery: 'software project table',
    forum: 'overlook collaboration bench'
  };
  for (const [j, floor] of form.floors.entries()) {
    let plan = f.inset(f.rings(floor.rings), -.7);
    const y = floor.level;
    if (j === 0 && form.floors.length > 1) {
      const upper = f.rings(form.floors[1].rings);
      plan = f.clip(plan, upper);
    }
    const box = (u, v, X, Z) => f.rings([[[u, v], [X, v], [X, Z], [u, Z]].map(p => axis.world(...p))]);
    let count = 0;
    for (let u = -34; u <= 32 && count < 2; u += 4) for (const v of [12, -12, 7, -7, 3, -3, 17, -17, 0, 9, -9, 19, -19]) {
      if (count >= 2) break;
      const p = box(u, v, u + 4.5, v + 1.6),
        approach = box(u - .3, v - 2.5, u + 4.8, v + 1.7);
      if (f.cut(approach, plan).area() > .002 || f.clip(approach, protectedPlan).area() > .002) continue;
      const body = f.prism(approach, y + .09, 6.5),
        local = body.boundingBox(),
        bb = {
          lo: local.min.map((n, i) => n + f.s.center[i]),
          hi: local.max.map((n, i) => n + f.s.center[i])
        };
      if (solids.some(m => overlaps(m.bb, bb) && f.clip(f.solid(m.mesh), body).volume() > .002)) continue;
      const id = (choices[s.kind] ?? 'review table') + ' ' + j + '-' + count;
      add(id, p, y + 2.5, .2, 'timber');
      for (const x of [u + .2, u + 4.05]) add(id + ' leg ' + x, box(x, v + .15, x + .2, v + 1.45), y, 2.5, 'steel');
      result.push(id);
      count++;
    }
  }
  for (const p of targets) {
    if (!p.points?.[0]?.length) continue;
    const ring = p.points[0],
      center = [0, 1].map(i => ring.reduce((n, q) => n + q[i], 0) / ring.length);
    const edges = ring.map((q, i) => [q, ring[(i + 1) % ring.length]]).sort((a, b) => Math.hypot(...b[0].map((v, i) => v - b[1][i])) - Math.hypot(...a[0].map((v, i) => v - a[1][i])));
    const [a, b] = edges[0],
      half = p.id.includes('N008') ? .5 : .42,
      dx = (a[0] - b[0]) * half,
      dz = (a[1] - b[1]) * half,
      y = (p.id.includes('robotics') || s.kind === 'forum' || s.kind === 'shop' ? s.level : form.floors[0].level) + 5.2;
    views.push({
      space,
      kind: 'pedestrian',
      name: s.field + ' ' + p.id,
      points: [[center[0] - dx, y, center[1] - dz], [center[0] + dx, y, center[1] + dz]]
    });
  }
  return result;
}
module.exports = {
  furnishings
};
