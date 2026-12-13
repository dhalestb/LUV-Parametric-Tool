const {
  stations,
  polygonBox,
  disk,
  ribbon,
  chains
} = require('../articulation-source/plan.cjs');
const {
  stroke
} = require('../articulation-campus/layout.cjs');
const programs = {
  biotech: ['Controlled research suites', 'resin'],
  finance: ['Fintech consultation suites', 'ash'],
  technology: ['Software project loft', 'terrazzo'],
  manufacturing: ['Fabrication and robotics hall', 'floor'],
  design: ['Design studios and material library', 'ash'],
  shared: ['Innovation forum and reception', 'terrazzo']
};
function zoning(name, s) {
  if (s.category === 'enclosed suspended room') return [[1, 'finance']];
  if (s.source.startsWith('boundary-')) return s.source.endsWith('ground') ? [[.31, 'biotech'], [.62, 'technology'], [1, 'design']] : [[.47, 'technology'], [1, 'design']];
  if (s.source.startsWith('linear-gallery-lobby')) return [[.48, 'finance'], [1, 'shared']];
  if (s.source.includes('upper-')) return [[1, name === 'Southern' && !s.source.includes('second') ? 'manufacturing' : s.source.includes('second') ? 'design' : 'technology']];
  return name === 'Northern' ? [[.23, 'biotech'], [.47, 'shared'], [.79, 'technology'], [1, 'finance']] : [[.28, 'biotech'], [.69, 'manufacturing'], [1, 'design']];
}
function interiors(ctx) {
  const {
    f,
    m,
    emit,
    excavate,
    occupied,
    obstacles,
    records
  } = ctx;
  for (const [i, s] of m.surfaces.filter(s => s.category === 'lobby passage').entries()) {
    const rec = {
      id: 'Lobby arrival ' + (i + 1),
      source: s.source,
      sector: 'circulation'
    };
    const floor = f.rings(s.rings);
    emit(rec, 'flush wayfinding inlay', 'terrazzo', floor, s.level - .085, .105, 'reconstructed');
    const row = stations(s.rings, 1).flat().sort((a, b) => b.w - a.w)[0];
    if (!row || row.w < 6) continue;
    const edge = polygonBox(f, row.ax, row.u, row.lo + .55, 3.8, .37);
    emit(rec, 'illuminated low arrival rail', 'ash', f.clip(floor, edge), s.level + .06, 1.28);
    emit(rec, 'arrival light strip', 'light', f.clip(floor, edge), s.level + 1.34, .08);
  }
  for (const s of m.surfaces.filter(s => s.category === 'source floor' || s.category === 'enclosed suspended room')) {
    const suspended = s.category === 'enclosed suspended room';
    const base = f.rings(s.rings),
      edge = f.inset(base, suspended ? -.08 : -1.35);
    const surveyed = stations(s.rings, 2).flat();
    if (!surveyed.length || edge.isEmpty()) continue;
    const ax = surveyed[0].ax,
      local = s.rings.flat().map(p => ax.local(...p));
    const us = local.map(p => p[0]),
      vs = local.map(p => p[1]);
    const lo = Math.min(...us),
      hi = Math.max(...us),
      low = Math.min(...vs) - 1,
      high = Math.max(...vs) + 1;
    const strip = (a, b) => polygonBox(f, ax, (a + b) / 2, (low + high) / 2, b - a, high - low);
    let start = lo - .1;
    for (const [fraction, sector] of zoning(m.name, s)) {
      const end = lo + (hi - lo) * fraction + .001,
        zone = f.clip(edge, strip(start, end));
      start = end;
      if (zone.area() < 14) continue;
      const floor = s.level,
        lowerPlate = s.source.startsWith('boundary') && s.source.endsWith('ground');
      const ceiling = suspended ? 7.2 : lowerPlate ? 8.35 : s.source.includes('upper-') ? 11.25 : sector === 'manufacturing' ? 23.8 : sector === 'shared' ? 18.5 : sector === 'technology' ? 15.25 : 11.25;
      const id = m.name[0] + '-' + String(records.length + 1).padStart(2, '0');
      const record = {
        id,
        source: s.source,
        typology: s.type,
        sector,
        title: programs[sector][0],
        level: floor,
        clearHeight: ceiling,
        footprint: f.contours(zone),
        scheduledFt2: zone.area(),
        suspended,
        cameras: [],
        purpose: []
      };
      records.push(record);
      const add = (label, material, p, y, h, role = 'added') => emit(record, label, material, p, y, h, role);
      if (suspended) {
        const row = surveyed.sort((a, b) => b.w - a.w)[0];
        const offset = (row.lo + row.hi) / 2;
        const detail = (label, mat, u, v, w, d, y, h) => add(label, mat, f.clip(zone, polygonBox(f, ax, row.u + u, offset + v, w, d)), floor + y, h);
        detail('integrated wall writing shelf', 'ash', 0, row.w * .29, 4.4, .72, 2.45, .16);
        detail('felt pinup and acoustic return', 'acoustic', 0, row.w * .43, 4, .19, 3.35, 2.25);
        detail('meeting light', 'light', 0, 0, 2.8, .22, 6.9, .12);
        add('suspended room finish', 'ash', zone, floor - .02, .055, 'reconstructed');
        const cam = m.paths.find(r => r.name.includes('Suspended room') && r.length > 6);
        if (cam) {
          const q = cam.points[0],
            a = cam.points.at(-1);
          record.cameras.push({
            eye: q,
            at: a
          });
        }
        record.purpose.push('Fit out the original suspended enclosure and preserve both letter-edge bearings');
        continue;
      }
      const protectedHoles = ctx.voidsAt(floor);
      const floorPlan = f.cut(zone, protectedHoles);
      const bodyReserve = obstacles(floor, ceiling);
      const available = f.cut(floorPlan, bodyReserve);
      const bays = surveyed.filter(row => {
        const u = row.u;
        return u >= end - (hi - lo) * fraction - 2 && f.clip(zone, disk(f, row.point(.5), .36)).area() > .08;
      });
      const planeRows = stations(record.footprint, 2);
      const runs = chains(planeRows, 6, 2);
      const circulation = f.clip(zone, f.join(runs.map(run => ribbon(f, run, row => Math.max(.05, .46 - 2.3 / row.w), row => Math.min(.92, .46 + 2.3 / row.w)))));
      const functional = f.cut(available, f.inset(circulation, .25));
      const roomAir = f.inset(zone, -.18);
      let piers = [];
      for (const row of bays.filter((_, j) => j % 14 === 6 && _.w > 23)) {
        for (const t of [.13, .88]) piers.push(disk(f, row.point(t), .76, 8));
      }
      const clear = f.cut(roomAir, f.join(piers));
      excavate(clear, floor + .036, ceiling + .18, record.id);
      add('continuous occupied floor finish', programs[sector][1], floorPlan, floor - .16, .19, 'reconstructed');
      const lid = f.cut(zone, ctx.voidsAt(floor + ceiling, .45));
      add('ceiling integrated with source enclosure', 'partition', lid, floor + ceiling, .16, 'reconstructed');
      // Follow the actual perimeter of the stepped or irregular parent plate. Retain the exterior source wall.
      const boundary = f.clip(f.cut(f.inset(base, -.75), f.inset(base, -1.37)), strip(Math.min(...record.footprint.flat().map(p => ax.local(...p)[0])), end));
      const facade = f.cut(boundary, bodyReserve);
      if (s.type !== 'linear-edge-gallery') {
        const margin = f.cut(f.inset(base, .65), f.inset(base, -1.65));
        for (let u = Math.floor(Math.min(...record.footprint.flat().map(p => ax.local(...p)[0])) / 15) * 15 + 3; u + 7 < end; u += 15) {
          const windowBand = f.clip(f.clip(margin, strip(u, u + 7.5)), f.inset(zone, 1.95));
          if (windowBand.area() > 1) excavate(windowBand, floor + 3.05, Math.min(5.6, ceiling - 4.1), record.id);
          add('window mullion ' + u, 'steel', f.clip(facade, strip(u + 3.68, u + 3.88)), floor + 2.69, Math.min(6.1, ceiling - 3.45));
        }
        add('perimeter sill', 'wall', facade, floor + .03, 2.65, 'reconstructed');
        add('inset clerestory and windows', 'glass', facade, floor + 2.68, Math.max(1, ceiling - 3.25), 'reconstructed');
        add('head beam', 'steel', facade, floor + ceiling - .55, .54, 'reconstructed');
      }
      const usable = runs.flat().sort((a, b) => a.u - b.u);
      let last = -Infinity,
        index = 0;
      const baySpacing = {
        biotech: 16,
        finance: 17,
        technology: 23,
        manufacturing: 31,
        design: 22,
        shared: 24
      }[sector];
      for (const row of usable) {
        if (row.u - last < baySpacing || row.w < 7.3) continue;
        const axis = row.ax,
          u = row.u;
        const box = (du, t, width, depth) => polygonBox(f, axis, u + du, row.lo + t * row.w, width, depth);
        const part = (label, mat, p, z, h, role = 'added') => add(label + ' ' + index, mat, f.clip(functional, p), floor + z, h, role);
        const block = (label, mat, du, t, w, d, z, h) => part(label, mat, box(du, t, w, d), z, h);
        const divider = (at, t, width, depth, mat = 'partition', full = ceiling - .3) => block('room divider', mat, at, t, width, depth, .035, full);
        const table = (du, t, w, d, label) => {
          block(label + ' top', 'ash', du, t, w, d, 2.55, .19);
          block(label + ' base', 'graphite', du, t, w * .66, d * .45, .04, 2.52);
        };
        const chair = (du, t) => {
          block('upholstered seat', 'fabric', du, t, 1.6, 1.6, 1.38, .27);
          block('seat pedestal', 'steel', du, t, .52, .55, .03, 1.35);
          block('seat back', 'fabric', du + .72, t, .19, 1.55, 1.55, 1.55);
        };
        // Fit real partitions, jambs and a door leaf into a cross-wall, retaining a clear approached entrance.
        function doorWall(du, t, depth, mat) {
          const door = 3.4,
            left = (depth - door) / 2;
          if (left < .45) return;
          for (const sign of [-1, 1]) divider(du, t + sign * (door + left) / 2 / row.w, .46, left, mat);
          block('door lintel', 'steel', du, t, .56, door, 7.25, Math.max(.24, ceiling - 7.5));
          block('open door leaf', 'ash', du + 1.48, t + (door / 2 - .12) / row.w, 3.1, .14, .06, 7);
        }
        if (sector === 'biotech') {
          doorWall(-6.8, .76, row.w * .42, 'partition');
          divider(0, .92, 12, .35, 'service');
          block('service cabinet', 'service', 1, .85, 7, 1.9, .03, 3);
          block('research island', 'partition', 0, .72, 7, 2.6, .04, 2.85);
          block('resin bench cap', 'resin', 0, .72, 7.4, 2.9, 2.89, .18);
          block('glazed observation panel', 'glass', -6.8, .14, .35, row.w * .19, 3.1, 4.1);
          divider(-6.8, .14, .4, row.w * .19, 'wall', 3.05);
          table(1, .19, 6.2, 2.15, 'preparation bench');
        } else if (sector === 'finance') {
          doorWall(-6.7, .76, row.w * .41, 'acoustic');
          divider(0, .93, 11, .35, 'acoustic');
          block('meeting screen', 'graphite', -5.8, .79, .18, 3.7, 3.2, 2.35);
          table(0, .76, 4.8, 2.6, 'consultation table');
          chair(3.3, .76);
          chair(-3.3, .76);
          block('shared reception counter', 'ash', 0, .21, 7, 1.9, .03, 3.15);
        } else if (sector === 'technology') {
          table(-1, .72, 9, 3.7, 'collaboration bench');
          chair(4.8, .72);
          chair(-6.8, .72);
          block('stepped project seat', 'ash', 1, .17, 8, 3, .04, .85);
          block('upper project bench', 'fabric', 1, .12, 8, 1.4, .88, 1);
          block('digital pinup', 'graphite', -7, .76, .32, 5.5, 2.5, 4);
          divider(-7, .76, .25, 6.1, 'acoustic', 2.45);
        } else if (sector === 'manufacturing') {
          table(-3, .82, 9, 3.2, 'assembly bench');
          block('service gantry column', 'steel', 7, .16, .7, 1.1, .05, ceiling - 1);
          block('gantry runway', 'graphite', 0, .16, 14, 1.1, ceiling - 1.28, .78);
          block('equipment plinth', 'graphite', 0, .73, 5.5, 4, .035, .55);
          block('robot base', 'steel', 0, .73, 1.4, 1.4, .58, 2.8);
          block('test arm', 'clay', 1.2, .73, 3, .55, 3.25, .62);
          block('articulated tool head', 'steel', 2.45, .73, .48, .52, 2.6, .78);
        } else if (sector === 'design') {
          table(0, .71, 8, 4, 'studio worktable');
          chair(5, .71);
          for (const z of [1.1, 2.7, 4.3]) block('material sample rack ' + z, 'ash', 0, .9, 9, .95, z, .18);
          for (let j = -2; j <= 2; j++) block('sample panel ' + j, 'sample', j * 1.35, .895, 1.1, .29, 2.89, 1.14);
          divider(-7, .16, .35, row.w * .22, 'acoustic', 6.25);
        } else {
          block('forum bench', 'ash', 0, .16, 10, 2.55, .04, .95);
          block('forum back tier', 'ash', 0, .1, 10, 1.9, 1, 1.1);
          block('presentation wall', 'acoustic', -7, .74, .44, row.w * .27, 0, 7.25);
          block('exhibition screen', 'graphite', -6.72, .74, .1, 4.6, 2.7, 2.5);
          table(1, .81, 6.8, 2.65, 'shared reception desk');
        }
        block('acoustic ceiling blade', 'acoustic', 0, .74, 9, .32, ceiling - .78, .73);
        block('suspended linear luminaire', 'light', 0, .77, 8, .38, ceiling - .87, .15);
        // Cameras look diagonally down the clear aisle toward a furnished bay.
        const eye = row.ax.world(u - 4, row.lo + .46 * row.w),
          at = row.ax.world(u + 4, row.lo + .76 * row.w);
        if (f.clip(zone, disk(f, eye, .35)).area() > .25) record.cameras.push({
          eye: [eye[0], floor + 5.2, eye[1]],
          at: [at[0], floor + 3.3, at[1]]
        });
        last = u;
        index++;
      }
      if (!index) {
        // Compact reception and consultation pockets use wall fittings at the usable side of a thin source bay.
        const compact = stations(f.contours(functional), .6).flat().filter(r => r.w > 1).sort((a, b) => b.w - a.w);
        for (const row of compact) {
          const mid = (row.lo + row.hi) / 2,
            footprint = (width, depth) => f.clip(functional, polygonBox(f, row.ax, row.u, mid, width, depth));
          const work = footprint(4, 1.55);
          if (work.area() < 4) continue;
          add(sector === 'finance' ? 'consultation work surface' : 'reception counter', 'ash', work, floor + 2.7, .22);
          add('casework and storage', 'partition', footprint(3.6, 1.25), floor + .05, 2.65);
          add(sector === 'finance' ? 'privacy screen' : 'visitor display', 'acoustic', footprint(3.4, .19), floor + 3.1, 2.35);
          add('linear task light', 'light', footprint(3.5, .28), floor + ceiling - .22, .16);
          index++;
          break;
        }
      }
      record.bays = index;
      record.purpose.push('Recover the continuous parent floor and clear the interior up to its program ceiling', 'Fit program partitions and finishes beside the longitudinal circulation');
      occupied.push({
        record,
        plan: floorPlan
      });
    }
  }
}
module.exports = {
  interiors,
  programs
};
