const {
  bounds,
  overlaps
} = require('./model.cjs');
// The new S001 promenade shares an edge with the reviewed upper observation floor.
function observation(f, room, items, views, h) {
  const upper = room.floors[1],
    ring = upper.rings[0],
    center = room.scope[0].reduce((p, q) => [p[0] + q[0] / room.scope[0].length, p[1] + q[1] / room.scope[0].length], [0, 0]);
  const edges = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length],
      x = (a[0] + b[0]) * .5,
      z = (a[1] + b[1]) * .5,
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz);
    return {
      x,
      z,
      len,
      dx: dx / len,
      dz: dz / len
    };
  }).filter(e => e.len > 18);
  edges.sort((a, b) => Math.hypot(b.x - center[0], b.z - center[1]) - Math.hypot(a.x - center[0], a.z - center[1]));
  const sector = f.rings([h.polygon]),
    protectedCell = f.rings(room.probeGeometry.find(p => p.id === 'robotics work cell').points),
    floor = f.rings(upper.rings);
  for (const edge of edges) {
    const {
        x,
        z,
        dx,
        dz,
        len
      } = edge,
      L = Math.min(15, len / 2 - 1);
    for (const sign of [-1, 1]) {
      const point = (a, b) => [x + dx * a - sign * dz * b, z + dz * a + sign * dx * b],
        rect = (a, b, A, B) => f.rings([[[a, b], [A, b], [A, B], [a, B]].map(p => point(...p))]);
      const plan = rect(-L, .02, L, 8.2);
      if (f.clip(plan, floor).area() > .02 || f.clip(plan, protectedCell).area() > .02 || f.cut(plan, sector).area() > .01) continue;
      const cutPlan = f.join([plan, rect(-3, -1.4, 3, 1)]),
        cut = f.prism(cutPlan, upper.level + .01, 60),
        local = cut.boundingBox(),
        bb = {
          lo: local.min.map((v, i) => v + f.s.center[i]),
          hi: local.max.map((v, i) => v + f.s.center[i])
        };
      for (const part of items.filter(p => p.space === room.id && overlaps(bb, bounds(p.mesh)))) part.mesh = f.mesh(f.cut(f.solid(part.mesh), cut));
      const emit = (id, role, material, p, y, H) => items.push({
        id: room.id + '/' + id,
        space: room.id,
        role,
        material,
        mesh: f.mesh(f.prism(p, y, H))
      });
      const y = upper.level,
        bed = rect(-L + .7, 6.1, L - .7, 7.65);
      emit('overlook cantilever soffit', 'structure', 'steel', plan, y - .68, .45);
      emit('overlook waterproof tray', 'envelope', 'membrane', plan, y - .23, .12);
      emit('promenade stone', 'landscape deck', 'walk', plan, y - .11, .11);
      emit('planter edge', 'landscape', 'timber', f.cut(bed, f.inset(bed, -.25)), y, 1.4);
      emit('soil', 'landscape', 'soil', f.inset(bed, -.25), y, 1.27);
      for (let a = -L + 2; a < L - 1; a += 2.3) {
        const crown = f.rings([Array.from({
          length: 7
        }, (_, j) => point(a + Math.cos(j * .898) * .85, 6.9 + Math.sin(j * .898) * .56))]);
        emit('coastal grass ' + a, 'landscape', 'leaf', crown, y + 1.27, 1 + .25 * Math.cos(a));
      }
      emit('bay bench', 'landscape', 'timber', rect(-L + .8, 4.9, -L + 6, 6.1), y + 1.2, .35);
      for (const [a, b, A, B] of [[-L, 8, L, 8.18], [-L, 0, -L + .14, 8], [L - .14, 0, L, 8]]) emit('guard ' + a + ',' + b, 'guard', 'glass', rect(a, b, A, B), y, 3.5);
      const toCam = (a, b) => {
        const p = point(a, b);
        return [p[0], y + 5.2, p[1]];
      };
      views.push({
        space: room.id,
        kind: 'pedestrian',
        name: 'S001 observation stair landing to bay garden',
        points: [toCam(0, -2.2), toCam(0, 3), toCam(L - 1.8, 3)]
      });
      const walk = f.cut(plan, f.join([bed, rect(-L + .8, 4.9, -L + 6, 6.1)]));
      room.garden.push({
        id: 'S001 elevated garden',
        level: y,
        rings: f.contours(bed),
        area: bed.area(),
        classification: 'planted'
      }, {
        id: 'S001 planted gallery',
        level: y,
        rings: f.contours(walk),
        area: walk.area(),
        classification: 'open promenade'
      });
      return {
        plan: cutPlan,
        from: y - .70
      };
    }
  }
  throw Error('Unable to fit S001 upper gallery without interfering with the robotics cell.');
}
module.exports = {
  observation
};
