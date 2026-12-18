const {
  axes,
  programs
} = require('./layout.cjs');
const {
  r3
} = require('./model.cjs');
const ground = 1;
function design(f, s, datum, variant = 'balanced') {
  const a = axes(s.x, s.z, s.angle),
    {
      u,
      v
    } = s,
    footprint = f.rings([s.ring]),
    parts = [],
    floors = [],
    garden = [],
    views = [],
    sections = [],
    air = [],
    clearances = [];
  const region = p => f.rings([p.map(q => a.world(...q))]);
  const rect = (x, z, X, Z) => region([[x, z], [X, z], [X, Z], [x, Z]]);
  const point = (x, y, z) => {
    const p = a.world(x, z);
    return [p[0], datum + y, p[1]];
  };
  const emit = (id, role, material, p, low, high) => {
    if (high - low <= .00001 || p.isEmpty()) return;
    const mesh = f.mesh(f.prism(p, datum + low, high - low));
    parts.push({
      id: s.id + '/' + id,
      space: s.id,
      role,
      material,
      mesh
    });
  };
  const box = (id, role, material, x, z, X, Z, y, Y) => emit(id, role, material, rect(x, z, X, Z), y, Y);
  const view = (label, kind, points) => views.push({
    name: s.id + ' ' + label,
    kind,
    space: s.id,
    points: points.map(p => point(...p).map(r3))
  });
  const plane = (id, p, y, classification) => ({
    id,
    level: r3(datum + y),
    rings: f.contours(p),
    area: r3(p.area()),
    classification
  });
  function planting(id, x, z, X, Z, y, tall = false) {
    const bed = rect(x, z, X, Z),
      soil = f.inset(bed, -.32);
    emit(id + ' bed', 'landscape', 'timber', f.cut(bed, soil), y, y + 1.65);
    emit(id + ' soil', 'landscape', 'soil', soil, y, y + 1.55);
    const n = Math.max(1, Math.floor((X - x) / 3));
    for (let i = 0; i < n; i++) {
      const px = x + (i + .5) * (X - x) / n,
        pz = (z + Z) / 2,
        rad = Math.min(1.45, (Z - z) * .39, (X - x) * .35),
        height = tall && i === 0 ? 4.1 : 1.35 + .26 * (i % 3);
      const disc = r => region(Array.from({
        length: 8
      }, (_, k) => [px + Math.cos(k * Math.PI / 4) * r, pz + Math.sin(k * Math.PI / 4) * r * .8]));
      emit(id + ' stem ' + i, 'landscape', 'timber', disc(.13), y + 1.55, y + 1.55 + height);
      const crown = Array.from({
        length: 8
      }, (_, k) => point(px + Math.cos(k * Math.PI / 4) * rad, y + 1.5 + height, pz + Math.sin(k * Math.PI / 4) * rad * .8));
      const positions = [...point(px, y + height + .95, pz), ...crown.flat(), ...point(px, y + height + 2.7, pz)],
        indices = [];
      for (let k = 0; k < 8; k++) {
        indices.push(0, 1 + k, 1 + (k + 1) % 8, 9, 1 + (k + 1) % 8, 1 + k);
      }
      parts.push({
        id: s.id + '/' + id + ' foliage ' + i,
        space: s.id,
        role: 'landscape',
        material: tall ? 'canopy' : 'leaf',
        mesh: {
          positions,
          indices
        }
      });
    }
    garden.push(plane(id, bed, y, 'planted'));
    return bed;
  }
  function rail(id, x, z, X, Z, y) {
    const dx = X - x,
      dz = Z - z,
      len = Math.hypot(dx, dz),
      nx = -dz * .09 / len,
      nz = dx * .09 / len;
    emit(id + ' rail', 'guard', 'guard', region([[x + nx, z + nz], [X + nx, Z + nz], [X - nx, Z - nz], [x - nx, z - nz]]), y + 3.32, y + 3.52);
    for (let j = 0, n = Math.ceil(len / 4); j <= n; j++) {
      const px = x + dx * j / n,
        pz = z + dz * j / n;
      box(id + ' post ' + j, 'guard', 'guard', px - .085, pz - .085, px + .085, pz + .085, y, y + 3.38);
    }
  }
  function flight(id, x, z, width, run, bottom, rise, direction = 1) {
    const n = Math.ceil(rise / .575);
    for (let j = 0; j < n; j++) {
      const a = x + direction * j * run / n,
        b = x + direction * (j + 1) * run / n;
      box(id + ' tread ' + (j + 1), 'circulation', 'stair', Math.min(a, b), z, Math.max(a, b), z + width, bottom + rise * j / n - .48, bottom + rise * (j + 1) / n);
    }
  }
  if (s.kind === 'amphitheater') {
    const cuts = [-u, -u / 3, u / 3, u],
      tops = [ground, ground + 1.65, ground + 3.30];
    for (let j = 0; j < 3; j++) {
      const l = cuts[j],
        r = cuts[j + 1],
        y = tops[j],
        surface = f.clip(footprint, rect(l, -v, r, v)),
        stairSlot = j ? rect(l, -2, l + 3.45, 2) : null,
        deck = stairSlot ? f.cut(surface, stairSlot) : surface;
      emit('terrace ' + j, 'landscape deck', 'walk', deck, 0, y);
      if (stairSlot) {
        flight('garden steps ' + j, l, -2, 4, 3.45, tops[j - 1], 1.65);
      }
      const bed = planting('coastal bed ' + j, l + 2, v - 4, r - 1, v - 1, y, j === 2);
      const seat = rect(l + 2, v - 5.3, r - 1, v - 4);
      emit('seat ' + j, 'landscape', 'timber', seat, y + 1.35, y + 1.65);
      const hard = f.cut(deck, f.join([bed, seat]));
      garden.push(plane('terrace ' + j, hard, y, 'open gathering'));
      if (j) rail('back ' + j, l + 1, v - .5, r - 2, v - .5, y);
    }
    // Door on the long side enters the middle terrace by a separate three-riser stair.
    const door = rect(-2, -v, 2, -v + 3.5);
    const mid = parts.find(p => p.id.endsWith('/terrace 1'));
    if (mid) {
      mid.mesh = f.mesh(f.cut(f.solid(mid.mesh), f.prism(door, datum, 4.5)));
    }
    for (let i = 0; i < 3; i++) box('garden entrance ' + i, 'circulation', 'stair', -2, -v + i * 1.15, 2, -v + (i + 1) * 1.15, 0, ground + (i + 1) * .55);
    box('shade posts A', 'structure', 'steel', u / 3 + 1, v - 4, u / 3 + 1.25, v - 3.75, tops[2], tops[2] + 8);
    box('shade posts B', 'structure', 'steel', u - 3, v - 4, u - 2.75, v - 3.75, tops[2], tops[2] + 8);
    for (let i = 0; i < 7; i++) box('shade blade ' + i, 'envelope', 'timber', u / 3 + .7, v - 6 + i * .7, u - 2, v - 5.68 + i * .7, tops[2] + 7.6, tops[2] + 8);
    view('terrace ascent', 'pedestrian', [[-u + 3, ground + 5.2, 0], [cuts[1] - .4, ground + 5.2, 0], [cuts[1] + 3.5, tops[1] + 5.2, 0], [cuts[2] - .4, tops[1] + 5.2, 0], [cuts[2] + 3.5, tops[2] + 5.2, 0], [u - 2.5, tops[2] + 5.2, 0]]);
    return {
      parts,
      floors,
      garden,
      views,
      air,
      clearances,
      sections,
      roof: tops[2] + 8,
      variant
    };
  }
  const promenade = s.kind === 'promenade',
    open = s.program === 'tech' || s.program === 'design' || s.program === 'shared';
  const pitch = s.program === 'shop' ? 22 : promenade ? 12 : s.program === 'bio' ? 13 : 12;
  const levels = promenade ? 2 : s.cap < 24 ? 1 : Math.max(1, Math.min(s.cap === 60 ? 4 : 3, Math.floor((s.cap - 1.5) / pitch)));
  const upper = Array.from({
    length: levels
  }, (_, i) => ground + i * pitch);
  const roof = promenade ? ground + pitch + 11 : Math.min(s.cap - .8, upper.at(-1) + (s.program === 'shop' ? 22 : open ? 17 : 12));
  const width = 3.8,
    stairZ = v - 9.35,
    run = Math.ceil(pitch / 2 / .575) * 1.08,
    x0 = -run / 2 - 1.65,
    x1 = x0 + run;
  const stairwell = rect(x0, stairZ - .16, x1 + 4.35, stairZ + 2 * width + .55);
  const shaft = promenade ? rect(-u + 1.4, v - 7, -u + 6.4, v - 1.8) : rect(-u + 2.7, -v + 5, -u + 8, -v + 10.4),
    wet = promenade ? rect(-u + 1.4, v - 10, -u + 4.5, v - 7) : rect(-u + 2.7, -v + 10.4, -u + 8, Math.min(v - 5, -v + 14.8));
  const overhead = [];
  const pathStrip = rect(-u + 1, -v + .55, u - 1, -v + 4.75);
  if (levels > 1) {
    const door = promenade ? rect(-u + 2, v - 7.15, -u + 5.7, v - 6.6) : rect(-u + 3.4, -v + 4.9, -u + 7, -v + 5.5);
    const wall = f.cut(f.cut(shaft, f.inset(shaft, -.32)), door);
    emit('accessible lift shaft reservation', 'core', 'service', wall, ground, roof - .65);
  }
  if (!wet.isEmpty()) emit('service riser', 'service', 'service', wet, ground, roof - .65);
  for (let j = 0; j < levels; j++) {
    const y = upper[j],
      next = upper[j + 1] ?? roof;
    let full = footprint,
      voidShape = null;
    if (j && open && u >= 18 && !promenade) {
      const half = variant === 'occupation' ? u * .22 : u * .42;
      voidShape = rect(-half, -v + 5.5, half, Math.min(v - 6, 2.8));
      full = f.cut(full, voidShape);
      if (!voidShape.isEmpty()) {
        rail('overlook ' + j, -half, -v + 5.65, half, -v + 5.65, y);
      }
    }
    if (j) full = f.cut(f.cut(full, stairwell), shaft);
    const terrace = promenade && j === 1 ? f.clip(full, rect(-u, -v, u, -1.3)) : null;
    let interior = terrace ? f.cut(full, terrace) : full;
    emit('occupied slab ' + j, 'interior floor', 'floor', interior, y - .62, y);
    if (terrace) {
      emit('gallery waterproof assembly', 'envelope', 'membrane', terrace, y - .74, y - .27);
      emit('gallery pavers', 'landscape deck', 'walk', terrace, y - .27, y);
      const beds = [planting('gallery planter L', -u + 3, -v + 1, -4, -v + 3.5, y, true), planting('gallery planter R', 4, -v + 1, u - 4, -v + 3.5, y)];
      const bench = rect(-u + 3, -v + 3.6, -5, -v + 4.7);
      emit('bay overlook seat', 'landscape', 'timber', bench, y + 1.28, y + 1.6);
      garden.push(plane('elevated gallery', f.cut(terrace, f.join([...beds, bench])), y, 'open promenade'));
      rail('gallery parapet', -u + 3, -v + .45, u - 4, -v + .45, y);
      for (let k = -u + 4; k < u - 4; k += 5.5) box('gallery sun blade ' + k, 'envelope', 'timber', k, -v + .8, k + .52, -v + 5, y + 8.3, y + 8.7);
      view('planted observation gallery', 'pedestrian', [[-u + 4, y + 5.2, -v + 7], [-4, y + 5.2, -v + 7], [4, y + 5.2, -v + 7], [u - 4, y + 5.2, -v + 7]]);
    }
    // Exterior glazing alternates with opaque spandrels and source-oriented metal mullions.
    const outer = promenade && j === 1 ? f.clip(footprint, rect(-u, -1.3, u, v)) : footprint;
    const rim = f.cut(outer, f.inset(outer, -.38)),
      entrance = rect(-2.75, promenade && j === 1 ? -1.55 : -v - .1, 2.75, promenade && j === 1 ? -.6 : -v + .65);
    const walls = f.cut(rim, entrance);
    emit('wall sill ' + j, 'envelope', 'wall', walls, y, y + 2.65);
    emit('glazed frontage ' + j, 'envelope', 'glass', walls, y + 2.65, next - 2.2);
    emit('header ' + j, 'envelope', 'wall', rim, next - 2.2, next - .58);
    if (!j || terrace) {
      box('entry timber jamb ' + j, 'envelope', 'timber', -2.86, promenade && j === 1 ? -1.3 : -v, -2.63, promenade && j === 1 ? -.85 : -v + .55, y, y + 8);
    }
    const postZones = [];
    for (let k = -u + 4; k <= u - 3; k += 10) {
      for (const z of [promenade && j === 1 ? -1.0 : -v + .52, v - .85]) {
        const p = rect(k - .24, z - .22, k + .24, z + .22);
        postZones.push(p);
        emit('frame ' + j + ' ' + k + ' ' + z, 'structure', 'steel', p, y, next - .52);
      }
      const beam = rect(k - .26, promenade && j === 1 ? -1.3 : -v + .35, k + .26, v - .35);
      emit('roof beam ' + j + ' ' + k, 'structure', 'steel', j < levels - 1 ? f.cut(beam, f.inset(stairwell, .24)) : beam, next - 1.15, next - .6);
    }
    const partitions = [];
    if (s.program === 'bio' || s.program === 'finance') {
      const seq = variant === 'occupation' ? [-.54, 0, .53] : s.program === 'bio' ? [-.32, .30] : [-.48, .44];
      for (const t of seq) {
        const p = rect(u * t - .19, -v + (s.program === 'bio' ? 6.6 : 8.2), u * t + .19, stairZ - .9);
        if (p.isEmpty()) continue;
        partitions.push(p);
        emit('tenant privacy partition ' + j + ' ' + t, 'interior wall', 'wall', p, y, next - .65);
        const returnWall = rect(u * t + .2, -v + 6.6, u * t + Math.max(1, u * .22), -v + 6.95);
        partitions.push(returnWall);
        emit('controlled entry return ' + j + ' ' + t, 'interior wall', 'timber', returnWall, y, y + 8.2);
      }
    } else if (s.program === 'design') {
      const p = rect(-u * .55, 0, -u * .55 + .45, Math.min(v * .47, 5));
      partitions.push(p);
      emit('material pinup screen ' + j, 'interior wall', 'timber', p, y, y + 6.1);
    }
    if (j < levels - 1) {
      const second = stairZ + width + .4,
        mid = y + pitch / 2;
      flight('outgoing stair ' + j, x0, stairZ, width, run, y, pitch / 2);
      flight('return stair ' + j, x1, second, width, run, mid, pitch / 2, -1);
      box('turning landing ' + j, 'circulation', 'stair', x1, stairZ, x1 + 4.3, second + width, mid - .55, mid);
      rail('landing edge ' + j, x1 + 4.13, stairZ, x1 + 4.13, second + width, mid);
      const z = stairZ + width / 2,
        w = second + width / 2;
      view('stair ' + (j + 1) + ' to ' + (j + 2), 'pedestrian', [[x0 - 1.6, y + 5.2, z], [x0, y + 5.2, z], [x1, mid + 5.2, z], [x1 + 2, mid + 5.2, z], [x1 + 2, mid + 5.2, w], [x1, mid + 5.2, w], [x0, next + 5.2, w], [x0 - 1.6, next + 5.2, w]]);
    }
    const reserves = f.clip(interior, f.join([shaft, wet, ...(levels > 1 ? [stairwell] : [])])),
      service = f.clip(interior, wet),
      core = f.cut(reserves, service),
      usable = f.cut(interior, f.join([rim, reserves, ...partitions, ...postZones]));
    const aisle = f.clip(usable, pathStrip),
      net = f.cut(usable, aisle);
    floors.push({
      ...plane('level ' + (j + 1), interior, y, 'occupied'),
      net: r3(net.area()),
      aisle: r3(aisle.area()),
      core: r3(core.area()),
      services: r3(service.area()),
      program: programs[s.program]
    });
    if (voidShape) air.push(plane('atrium opening ' + j, voidShape, y, 'void'));
    const clearZ = promenade && j === 1 ? 3 : -v + 2.8;
    if (!terrace) view('level ' + (j + 1) + ' public aisle', 'pedestrian', [[-u + 4, y + 5.2, clearZ], [0, y + 5.2, clearZ], [u - 5, y + 5.2, clearZ]]);
    overhead.push(outer);
  }
  emit('insulated roof', 'roof', 'roof', overhead.at(-1), roof - .6, roof);
  if (s.program === 'shop') {
    for (let k = -u + 5; k < u - 5; k += 8) box('high bay chord ' + k, 'structure', 'steel', k - .24, -v + .4, k + .24, v - .4, roof - 1.85, roof - 1.48);
  }
  if (s.program === 'shop' || open) {
    const clearHeight = (levels === 1 ? roof : upper[1]) - ground - 1.18;
    clearances.push({
      kind: s.program === 'shop' ? 'fabrication bay' : 'shared workspace',
      height: r3(clearHeight)
    });
  }
  return {
    parts,
    floors,
    garden,
    views,
    air,
    clearances,
    sections,
    roof,
    variant
  };
}
module.exports = {
  design,
  ground
};
