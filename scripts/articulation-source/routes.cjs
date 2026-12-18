const fs = require('node:fs'),
  path = require('node:path');
const {
    out: old
  } = require('../articulation-campus/model.cjs'),
  {
    verifyRoutes
  } = require('../articulation-campus/validation.cjs'),
  {
    elements
  } = require('../articulation-campus/inspect.cjs');
const out = path.resolve(old, '../../production-2b1/v1');
function repair(name) {
  const file = path.join(out, name + '.json'),
    b = JSON.parse(fs.readFileSync(file)),
    items = elements(path.relative(old, path.join(out, b.file)));
  const lines = b.routeCandidates,
    pass = lines.find(r => r.name === 'N001 to N008 continuous passage');
  if (pass) {
    const q = b.probes.find(v => v.name === pass.name).plan[0],
      mid = (a, b) => [(a[0] + b[0]) / 2, pass.points[0][1], (a[1] + b[1]) / 2];
    const edges = q.map((v, i) => [v, q[(i + 1) % q.length]]).sort((a, b) => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) - Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]));
    pass.points = edges.slice(0, 2).map(v => mid(...v));
  }
  const checked = verifyRoutes(items, lines, true);
  const candidates = [];
  for (const [index, route] of checked.entries()) {
    if (!route.failures.length || route.failures.length > 40 || !/Exchange court|garden ascent|Upper landscaped|Suspended room/.test(route.name)) continue;
    const source = lines[index],
      faults = route.failures.map(v => v.point);
    for (const dx of [-4, -2, -1, 0, 1, 2, 4]) for (const dz of [-4, -2, -1, 0, 1, 2, 4]) {
      if (!dx && !dz) continue;
      const pts = [];
      for (let i = 1; i < source.points.length; i++) {
        const a = source.points[i - 1],
          b = source.points[i],
          n = Math.ceil(Math.hypot(...a.map((v, j) => v - b[j])) / 1.1);
        for (let j = i === 1 ? 0 : 1; j <= n; j++) {
          const p = a.map((v, k) => v + (b[k] - v) * j / n),
            d = Math.min(...faults.map(q => Math.hypot(q[0] - p[0], q[2] - p[2]))),
            w = Math.max(0, 1 - d / 5);
          pts.push([p[0] + dx * w, p[1], p[2] + dz * w]);
        }
      }
      candidates.push({
        ...source,
        index,
        points: pts
      });
    }
  }
  const alternatives = verifyRoutes(items, candidates);
  for (const candidate of alternatives) {
    const previous = checked[candidate.index];
    if (candidate.complete && !previous.complete || !previous.complete && candidate.length > previous.length + .1) checked[candidate.index] = candidate;
  }
  const plan = require('./detour.cjs').planner(items),
    plans = [];
  for (const [j, r] of checked.entries()) {
    if (r.complete || !/Exchange court|garden ascent|Upper landscaped/.test(r.name)) continue;
    const points = plan(lines[j].points);
    if (points) plans.push({
      ...lines[j],
      index: j,
      points
    });
  }
  for (const r of verifyRoutes(items, plans)) if (r.complete) checked[r.index] = r;
  b.paths = checked.map(({
    failures,
    index,
    ...r
  }) => r);
  fs.writeFileSync(file, JSON.stringify(b));
  console.log(name, b.paths.filter(p => /Exchange court|N001 to N008|hall stair|garden ascent/.test(p.name)).map(p => [p.name, p.complete, p.length]));
}
repair(process.argv[2]);
