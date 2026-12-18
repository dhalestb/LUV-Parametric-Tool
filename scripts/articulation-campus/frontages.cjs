const {
  boundary
} = require('../articulation-height-review.cjs');
const {
  stroke,
  programs,
  profile
} = require('./layout.cjs');
const {
  r3
} = require('./model.cjs');
// Widen the pedestrian street into rooms using the actual residual footprint at each height band.
function frontages(f, h, c, arch, plot, occupied, way, network, items, rooms, views, addVolume) {
  const residual = f.cut(f.inset(plot, -1.8), f.join([f.inset(occupied, .8), way])),
    nearWay = f.inset(way, 25);
  const terraceLayers = arch.planLayers.filter(l => l.typology === 'vertical-walls' && /seating terrace [357]/.test(l.name)).map(l => f.rings(l.contours));
  const gardenProtection = f.inset(f.join(terraceLayers), 1.3),
    street = f.cut(f.clip(residual, nearWay), gardenProtection);
  const lines = network.routes.flatMap(r => r.line.slice(1).map((p, i) => [r.line[i], p]));
  const nearestWay = ([x, z]) => {
    let d = Infinity,
      q;
    for (const [a, b] of lines) {
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
        p = [a[0] + t * dx, a[1] + t * dz],
        v = Math.hypot(p[0] - x, p[1] - z);
      if (v < d) {
        d = v;
        q = p;
      }
    }
    return [d, q];
  };
  const used = [],
    level = h.datum + 1;
  for (const band of h.bands) {
    const clipped = f.clip(street, f.inset(f.rings(band.contours), -.08)),
      usable = f.clip(clipped, f.inset(f.inset(clipped, -5.6), 5.6));
    for (const piece of usable.decompose()) {
      f.own(piece);
      if (piece.area() < 165) continue;
      const rings = f.contours(piece),
        pts = rings.flat(),
        front = pts.map(p => [p, ...nearestWay(p)]).sort((a, b) => a[1] - b[1]);
      if (front[0][1] > 7) continue;
      const center = front[0][0],
        r = c.regions.reduce((a, b) => Math.hypot(b.center[0] - center[0], b.center[2] - center[1]) < Math.hypot(a.center[0] - center[0], a.center[2] - center[1]) ? b : a, c.regions[0]);
      const north = c.name.startsWith('Northern'),
        program = north ? band.cap === 60 ? 'finance' : band.cap === 20 ? 'design' : 'tech' : band.cap === 60 ? 'shop' : band.cap === 40 ? 'bio' : 'shared';
      const id = c.name[0] + '-F' + String(used.length + 1).padStart(2, '0'),
        clear = program === 'shop' ? 21 : program === 'tech' ? 17.5 : 13,
        ceiling = level + clear,
        emit = (label, role, material, p, y, H) => {
          if (!p.isEmpty()) items.push({
            id: id + '/' + label,
            space: id,
            role,
            material,
            mesh: f.mesh(f.prism(p, y, H))
          });
        };
      const doors = [];
      for (const [p, d, q] of front) {
        if (d > 7 || doors.some(v => Math.hypot(v[0][0] - p[0], v[0][1] - p[1]) < 38)) continue;
        doors.push([p, q]);
      }
      let entryAreas = [];
      for (const [p, q] of doors) {
        const dx = p[0] - q[0],
          dz = p[1] - q[1],
          l = Math.hypot(dx, dz) || 1;
        const end = [p[0] + 3 * dx / l, p[1] + 3 * dz / l],
          line = [q, end];
        const slot = stroke(f, [line], 5.5);
        entryAreas.push(slot);
        const threshold = f.cut(f.cut(f.clip(slot, plot), occupied), f.join([way, piece, ...used]));
        if (!threshold.isEmpty()) {
          emit('entry apron', 'circulation', 'walk', threshold, level - .55, .55);
          addVolume(threshold, level - .6, level + 8.4);
          used.push(threshold);
        }
      }
      const portals = f.join(entryAreas),
        rim = f.cut(piece, f.inset(piece, -.42)),
        openWall = f.cut(rim, portals);
      emit('continuous floor', 'interior floor', 'floor', piece, level - .65, .65);
      emit('terrace-facing sill', 'envelope', 'wall', openWall, level, 2.6);
      emit('frontage', 'envelope', program === 'bio' ? 'wall' : 'glass', openWall, level + 2.6, clear - 4.0);
      emit('clerestory head', 'envelope', 'wall', rim, ceiling - 1.4, 1.4);
      emit('roof', 'roof', 'roof', piece, ceiling, .6);
      const walls = [rim];
      const interior = f.inset(piece, -1.4),
        segments = interior.toPolygons().length;
      const xs = pts.map(p => p[0]),
        zs = pts.map(p => p[1]),
        minX = Math.min(...xs),
        maxX = Math.max(...xs),
        minZ = Math.min(...zs),
        maxZ = Math.max(...zs);
      const within = boundary(rings);
      for (let x = Math.ceil(minX / 18) * 18; x < maxX; x += 18) for (let z = Math.ceil(minZ / 18) * 18; z < maxZ; z += 18) {
        if (!within.inside(x, z)) continue;
        const rect = (a, b, A, B) => f.rings([[[a, b], [A, b], [A, B], [a, B]]]),
          pier = f.clip(piece, rect(x - .35, z - .35, x + .35, z + .35));
        if (program !== 'shop') {
          emit('frame ' + x + ',' + z, 'structure', 'steel', pier, level, clear);
          walls.push(pier);
        }
        const beam = f.clip(piece, rect(x - .35, z - 9, x + .35, z + 9));
        emit('secondary beam ' + x + ',' + z, 'structure', 'steel', beam, ceiling - .65, .65);
        if (program === 'finance' || program === 'bio') {
          const screen = f.cut(f.clip(interior, rect(x - .2, z + .5, x + .2, z + 4.5)), f.inset(portals, 3));
          emit('consultation screen ' + x + ',' + z, 'interior wall', 'timber', screen, level, program === 'bio' ? clear : 8);
          walls.push(screen);
        }
      }
      const aisles = f.clip(f.cut(piece, f.join(walls)), f.inset(portals, 1)),
        net = f.cut(piece, f.join([...walls, aisles]));
      rooms.push({
        id,
        kind: 'street frontage',
        source: r.sources[0],
        typology: r.typology,
        region: r.id,
        program,
        programName: programs[program],
        priority: profile[program],
        cap: band.cap,
        ring: rings[0],
        scope: rings,
        roof: ceiling + .6 - h.datum,
        floors: [{
          id: 'ground',
          level,
          area: r3(piece.area()),
          rings,
          net: r3(net.area()),
          aisle: r3(aisles.area()),
          core: 0,
          services: 0,
          program: programs[program],
          classification: 'occupied'
        }],
        garden: [],
        air: [],
        doors,
        clearances: [{
          kind: 'below roof beam',
          height: clear - .65
        }]
      });
      const [p, q] = doors[0],
        dx = p[0] - q[0],
        dz = p[1] - q[1],
        l = Math.hypot(dx, dz) || 1;
      views.push({
        name: id + ' public threshold',
        space: id,
        kind: 'pedestrian',
        points: [[q[0], level + 5.2, q[1]], [p[0] + dx / l * 10, level + 5.2, p[1] + dz / l * 10]]
      });
      used.push(piece);
      addVolume(piece, level - .7, ceiling + .64);
    }
  }
  return used;
}
module.exports = {
  frontages
};
