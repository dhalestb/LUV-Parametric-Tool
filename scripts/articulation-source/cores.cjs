const {
  stations,
  polygonBox
} = require('./plan.cjs');
const {
  stroke
} = require('../articulation-campus/layout.cjs');
function integrate(f, m, shell, existing) {
  const elements = [],
    core = [],
    floor = m.surfaces.filter(s => s.category === 'source floor');
  const add = (s, id, mat, p, y, h, role = 'added') => elements.push({
    source: s.source,
    id: s.source + ' / lift ' + id,
    role,
    space: s.type,
    material: mat,
    mesh: f.mesh(f.prism(p, y, h))
  });
  for (const upper of floor.filter(s => s.source.includes('/upper-') || s.source.endsWith('mezzanine'))) {
    const lower = floor.find(s => s.type === upper.type && s.level < upper.level - 4);
    if (!lower) continue;
    let plan = f.clip(f.rings(upper.rings), f.rings(lower.rings));
    for (const p of m.probes) plan = f.cut(plan, f.inset(f.rings(p.plan), .7));
    for (const p of (m.routeCandidates ?? m.paths).filter(p => p.kind === 'stair' || p.source === upper.source)) {
      plan = f.cut(plan, stroke(f, [p.points.map(v => [v[0], v[2]])], p.kind === 'stair' ? 5.5 : 3));
    }
    const rows = stations(f.contours(plan), 2).flat().sort((a, b) => b.w - a.w);
    let accepted = false;
    for (const s of rows) {
      if (s.w < 8.1) continue;
      const u = s.u,
        v = (s.lo + s.hi) / 2;
      const box = (du, dv, w, d) => polygonBox(f, s.ax, u + du, v + dv, w, d);
      const total = box(1.5, 0, 11, 8),
        shaft = box(0, 0, 8, 8);
      if (total.area() - f.clip(total, plan).area() > .025) continue;
      const y = lower.level,
        z = upper.level,
        inside = box(0, -.35, 7.22, 6.5),
        service = box(0, 3.43, 7.22, .58),
        landing = box(5.5, 0, 3, 7.5),
        mouth = box(3.95, -.35, 1.1, 4);
      let wall = f.prism(f.cut(shaft, inside), y, z - y + 7.35);
      for (const level of [y, z]) wall = f.cut(wall, f.prism(f.join([mouth, service]), level + .01, 7.1));
      shell = f.cut(shell, f.prism(shaft, y + .015, z - y + 7.45));
      for (const level of [y, z]) {
        shell = f.cut(shell, f.prism(landing, level + .015, 7.45));
        add(upper, 'landing ' + level, 'walk', landing, level - .12, .12, 'reconstructed');
      }
      elements.push({
        id: upper.source + ' / lift shaft',
        source: upper.source,
        space: upper.type,
        role: 'reconstructed',
        material: 'wall',
        mesh: f.mesh(wall)
      });
      add(upper, 'car sill', 'steel', inside, y, .12);
      add(upper, 'services', 'service', service, y + .1, z - y + 6.9);
      add(upper, 'shaft head', 'steel', shaft, z + 7.35, .15);
      core.push({
        source: upper.source,
        connected: lower.source,
        levels: [y, z],
        rings: f.contours(shaft),
        area: shaft.area(),
        serviceRings: f.contours(service),
        service: service.area(),
        landingArea: landing.area(),
        access: 'Schematic two-stop lift, fixed sill shown at the lower landing'
      });
      accepted = true;
      break;
    }
    if (!accepted) core.push({
      source: upper.source,
      connected: lower.source,
      levels: [lower.level, upper.level],
      area: 0,
      service: 0,
      access: 'Available overlapping plates could not fit the shaft and landing clear of protected circulation'
    });
  }
  return {
    shell,
    elements,
    core
  };
}
module.exports = {
  integrate
};
