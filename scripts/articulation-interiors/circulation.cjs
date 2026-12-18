const {
  stroke
} = require('../articulation-campus/layout.cjs');
const {
  insidePath,
  disk,
  stations,
  polygonBox
} = require('../articulation-source/plan.cjs');
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
function circulation(ctx) {
  const {
    f,
    m,
    emit,
    excavate,
    extensions,
    reservations
  } = ctx;
  const targets = m.routeCandidates.filter(r => r.name.includes('Upper landscaped') || r.name.includes('garden ascent'));
  function form(route) {
    const points = route.points;
    const earlierPaths=reservations.slice();
    const rec = {
      id: 'path-' + extensions.length,
      source: route.source,
      sector: 'circulation'
    };
    const isGarden = route.name.includes('garden'),
      gardenRise = route.name.includes('ascent');
    const width = isGarden ? 4.15 : 4.35;
    // Adjacent walking surfaces meet at the section normal through the shared station.
    const pts = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        n = Math.max(1, Math.ceil(Math.abs(b[1] - a[1]) / .5), Math.ceil(dist(a, b) / 4.8));
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const p = a.map((v, k) => v + (b[k] - v) * j / n);
        if (!pts.length || dist(p, pts.at(-1)) > .045) pts.push(p);
      }
    }
    if (pts.length < 2) return;
    const edges = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      return [[p[0] - (b[2] - a[2]) / l * width / 2, p[2] + (b[0] - a[0]) / l * width / 2], [p[0] + (b[2] - a[2]) / l * width / 2, p[2] - (b[0] - a[0]) / l * width / 2]];
    });
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        b = pts[i],
        top = (a[1] + b[1]) / 2 - 5.2;
      const p = f.clip(f.rings([[edges[i - 1][0], edges[i][0], edges[i][1], edges[i - 1][1]]]), ctx.site);
      if (p.area() < .04) continue;
      const endCaps = [a, b].map(v => disk(f, [v[0], v[2]], 1.85));
      const air = f.join([f.inset(p, .45), ...endCaps]);
      excavate(air, top + .035, 8.4, rec.id);
      emit(rec, 'walking course ' + i, isGarden ? 'clay' : 'walk', p, top - .26, .28, 'reconstructed', {
        passage: true
      });
      if(route.risers){
        const previousAir=f.join(earlierPaths.filter(r=>r.bottom<top+3.45 && r.top>top+.02).map(r=>r.plan));
        const rim=f.cut(stroke(f,[[edges[i-1][0],edges[i][0]],[edges[i-1][1],edges[i][1]]],.20),previousAir);
        emit(rec,'garden stair stringers '+i,'steel',rim,top-.93,.73,'reconstructed',{passage:true});
        emit(rec,'garden stair guards '+i,'guard',rim,top+.015,3.42,'added',{passage:true});
        if(i%8===4 && i<pts.length-3){
          const bearings=f.cut(f.join(edges[i].map(v=>disk(f,v,.23))),f.join(earlierPaths.filter(r=>r.bottom<top).map(r=>r.plan)));
          emit(rec,'garden stair bearings '+i,'wall',bearings,m.datum,Math.max(.1,top-m.datum-.18),'added',{passage:true});
        }
      }
      reservations.push({
        plan: air,
        bottom: top + .09,
        top: top + 8.4
      });
    }
    extensions.push({
      ...route,
      points: pts,
      reconstructed: true
    });
  }
  for (const t of targets) form(t);
  for (const stair of ctx.exteriorStairs) form(stair);
  // Connect garden and gallery via their occupied ground footprints. A path may cross their common edge.
  const lower = m.surfaces.filter(s => s.category === 'open performance terrace' || s.level < m.datum + 5 && s.type !== 'room-within-volume');
  const lowDomain = f.clip(ctx.site, f.inset(f.join(lower.map(s => f.rings(s.rings))), 2.25));
  const navigable = f.inset(lowDomain, -2.15);
  for (const garden of targets.filter(r => r.name.includes('garden ascent'))) {
    if(ctx.exteriorStairs.some(r=>r.source===garden.source)) continue;
    const flights = m.paths.filter(r => r.name.includes('stair ascent') && r.complete);
    const options = flights.flatMap(flight => [garden.points[0], garden.points.at(-1)].map(g => ({
      g,
      s: flight.points[0],
      flight
    }))).sort((a, b) => a.g[1] - b.g[1] || dist(a.g, a.s) - dist(b.g, b.s));
    let connected = false;
    for (const {
      g,
      s,
      flight
    } of options) {
      const approach = (a, b, d) => {
        const dx = a[0] - b[0],
          dz = a[2] - b[2],
          l = Math.hypot(dx, dz) || 1;
        return [a[0] + d * dx / l, a[2] + d * dz / l];
      };
      const porch = approach(s, flight.points[1], 5);
      const gardenEnd = approach(g, g === garden.points[0] ? garden.points[1] : garden.points.at(-2), 3.2);
      const stairs = flights.flatMap(flight => flight.points.slice(2).map(p => disk(f, [p[0], p[2]], 3.8)));
      const domain = f.cut(navigable, f.join(stairs));
      let xy;
      try {
        xy = [[g[0], g[2]], ...insidePath(f.contours(domain), gardenEnd, porch), [s[0], s[2]]];
      } catch {
        continue;
      }
      if (xy.length < 2) continue;
      const line = stroke(f, [xy], 4.15);
      if (f.cut(line, f.clip(ctx.site, f.inset(lowDomain, 1.75))).area() > 3) continue;
      const total = xy.slice(1).reduce((a, p, j) => a + dist(p, xy[j]), 0);
      if (total > 320 || Math.abs(g[1] - s[1]) > total * .12) continue;
      let length = 0;
      const pts = xy.map((p, i) => {
        if (i) length += dist(p, xy[i - 1]);
        const entryWeight = Math.max(0, 1 - length / Math.max(6, (g[1] - s[1]) * 10));
        return [p[0], s[1] + (g[1] - s[1]) * entryWeight, p[1]];
      });
      form({
        source: garden.source,
        space: 'vertical-walls',
        kind: 'walk',
        name: garden.name + ' · garden connection to ' + flight.source,
        points: pts,
        flight: flight.source
      });
      connected = true;
      break;
    }
    if (!connected) ctx.limits.push(garden.name + ' has no full-width route to a gallery stair within the surveyed garden and gallery ground footprints.');
  }
  if (m.name === 'Southern') {
    for (const p of m.probes.filter(p => p.name === 'occupied suite' || p.name === 'Court threshold')) {
      emit({
        id: 'Southern bearing ' + p.name,
        source: p.source,
        sector: 'circulation'
      }, 'continuous bearing plate', 'floor', f.rings(p.plan), p.level - .3, .31, 'reconstructed', {
        passage: true
      });
    }
  }
}
function secondaryLift(ctx) {
  const {
      f,
      m,
      emit,
      excavate
    } = ctx,
    missing = m.cores.find(c => !c.area);
  if (!missing) return;
  const upper = m.surfaces.find(s => s.source === missing.source && s.category === 'source floor');
  const lower = m.surfaces.find(s => s.source === missing.connected && s.category === 'source floor');
  const raw = f.clip(f.rings(upper.rings), f.rings(lower.rings)),
    both = f.cut(raw, ctx.obstacles(upper.level, 8));
  const options = stations(f.contours(both), 1).flat().sort((a, b) => b.w - a.w);
  for (const row of options) for (const t of [.25, .5, .75]) {
    const center = row.lo + t * row.w;
    const box = (u, v, w, d) => polygonBox(f, row.ax, row.u + u, center + v, w, d);
    const shaft = box(0, 0, 6.5, 7),
      landing = box(0, 5.8, 6.5, 4.6),
      inside = box(0, 0, 5.7, 6.2),
      entry = box(0, 3.4, 3.75, .8);
    if (f.cut(f.join([shaft, landing]), both).area() > .025 || f.clip(shaft, ctx.obstacles(lower.level, 8)).area() > .04) continue;
    const rec = {
        id: 'Southern upper lift',
        source: upper.source,
        sector: 'circulation'
      },
      rise = upper.level - lower.level;
    excavate(f.join([shaft, landing]), lower.level + .03, rise + 7.7, rec.id);
    const side = f.cut(f.cut(shaft, inside), entry);
    emit(rec, 'shaft returns', 'partition', side, lower.level, rise + 7.65, 'reconstructed', {
      passage: true
    });
    emit(rec, 'shaft door interstory spandrel', 'steel', f.clip(entry, f.cut(shaft, inside)), lower.level + 7.25, rise - 7.25, 'reconstructed', {
      passage: true
    });
    for (const y of [lower.level, upper.level]) emit(rec, 'landing ' + y, 'terrazzo', landing, y - .25, .27, 'reconstructed', {
      passage: true
    });
    emit(rec, 'lower lift car platform', 'steel', inside, lower.level - .2, .22, 'added', {
      passage: true
    });
    emit(rec, 'shaft head', 'steel', shaft, upper.level + 7.65, .22, 'added', {
      passage: true
    });
    ctx.lift = {
      source: upper.source,
      levels: [lower.level, upper.level],
      rings: f.contours(shaft),
      landing: f.contours(landing),
      area: shaft.area(),
      door: 3.75
    };
    ctx.reservations.push({
      plan: f.join([shaft, landing]),
      bottom: lower.level + .08,
      top: upper.level + 7.8
    });
    return;
  }
  ctx.limits.push('Southern second upper gallery has no fitted clear two-stop lift and landing within the overlapping occupied plates.');
}
module.exports = {
  circulation,
  secondaryLift
};
