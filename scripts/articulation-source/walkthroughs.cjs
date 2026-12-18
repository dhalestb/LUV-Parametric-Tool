const fs = require('node:fs');
const path = require('node:path');
const { base } = require('../articulation-refinement-solids.cjs');
const { elements } = require('../articulation-campus/inspect.cjs');
const { out: campus } = require('../articulation-campus/model.cjs');
const { verifyRoutes } = require('../articulation-campus/validation.cjs');
const { planner } = require('./detour.cjs');

const out = path.join(base, 'production-2b1/v1');
const read = name => JSON.parse(fs.readFileSync(path.join(out, name + '.json')));
const distance = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
function ontoPromenade(from, gallery) {
  const last = from.at(-1), matches = [];
  for (let j = 1; j < gallery.length; j++) {
    const a = gallery[j-1], b = gallery[j];
    const steps = Math.ceil(distance(a, b) / 2.5);
    for (let k = 0; k <= steps; k++) {
      const q = a.map((v, d) => v + (b[d] - v) * k / Math.max(1, steps));
      if (Math.abs(last[1] - q[1]) > 3.5 || distance(last, q) > 30) continue;
      matches.push({ q, j, d: distance(last, q) });
    }
  }
  const picks = [];
  for (const match of matches.sort((a, b) => a.d - b.d)) {
    if (picks.every(v => distance(v.q, match.q) > 2)) picks.push(match);
    if (picks.length === 5) break;
  }
  return picks;
}

function connections(model) {
  const items = elements(path.relative(campus, path.join(out, model.file)));
  const detour = planner(items), candidates = [];
  for (const gallery of model.paths.filter(r => r.name.includes('Upper landscaped') && r.length > 6)) {
    const stair = model.paths.find(r => r.source === gallery.source && r.name.includes('stair ascent') && r.complete);
    if (!stair) continue;
    const approaches = [[stair, 'Lower gallery stair']];
    for (const garden of model.paths.filter(r => r.name.includes('garden ascent') && r.length > 6)) {
      approaches.push([garden, 'Garden terrace']);
    }
    for (const [approach, kind] of approaches) {
      for (const { q, j } of ontoPromenade(approach.points, gallery.points)) {
        const link = [approach.points.at(-1), q];
        const around = detour(link);
        for (const joining of around ? [link, around] : [link]) {
          for (const promenade of [gallery.points.slice(j), gallery.points.slice(0, j).reverse()]) {
            if (!promenade.length || distance(q, promenade.at(-1)) < 6) continue;
            const pts = [...approach.points, ...joining, q, ...promenade];
            candidates.push({
              source: gallery.source, kind: 'stair', space: 'linear-edge-gallery', from: approach.source,
              name: 'F · ' + model.name + ' · ' + kind + ' to upper promenade · ' + gallery.source.split('/')[2],
              building: model.name, points: pts.filter((p, i) => !i || distance(pts[i-1], p) > .015)
            });
          }
        }
      }
    }
  }
  const best = new Map();
  for (const route of verifyRoutes(items, candidates)) {
    if (route.complete && (!best.has(route.name) || best.get(route.name).length < route.length)) best.set(route.name, route);
  }
  // Test the approach to each ground-floor gallery stair from the actual terrace.
  const transfers = [];
  for (const climb of best.values()) {
    if (!climb.name.includes('Lower gallery stair')) continue;
    for (const garden of model.paths.filter(r => r.name.includes('garden ascent') && r.length > 6)) {
      for (const points of [garden.points, [...garden.points].reverse()]) {
        const link = [points.at(-1), climb.points[0]];
        if (distance(...link) > 180 || Math.abs(link[0][1] - link[1][1]) > 7) continue;
        const around = detour(link);
        for (const joining of around ? [link, around] : [link]) {
          const trip = [...points, ...joining, ...climb.points];
          transfers.push({
            ...climb, from: garden.source, points: trip.filter((p, i) => !i || distance(trip[i-1], p) > .015),
            name: 'E–F · ' + model.name + ' · ' + garden.source.split('/')[1] + ' garden to ' + climb.source.split('/')[2]
          });
        }
      }
    }
  }
  for (const transfer of verifyRoutes(items, transfers)) {
    if (transfer.complete && (!best.has(transfer.name) || best.get(transfer.name).length < transfer.length)) best.set(transfer.name, transfer);
  }
  return [...best.values()].map(route => ({ ...route, connectedWalk: true }));
}
const review = read('Review');
review.series = review.series.filter(r => !r.connectedWalk);
for (const b of review.buildings) {
  const routes = connections(read(b.name));
  review.series.push(...routes);
  console.log(routes.map(r => [r.name, r.length]));
}
fs.writeFileSync(path.join(out, 'Review.json'), JSON.stringify(review));
