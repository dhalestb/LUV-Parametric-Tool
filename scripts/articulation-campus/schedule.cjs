const fs = require('node:fs'),
  path = require('node:path'),
  T = require('three');
const {
  MeshBVH
} = require('three-mesh-bvh');
const {
    elements
  } = require('./inspect.cjs'),
  {
    out,
    join,
    r3
  } = require('./model.cjs'),
  {
    boundary
  } = require('../articulation-height-review.cjs');
function survey(name) {
  const b = JSON.parse(fs.readFileSync(path.join(out, name + '.json'))),
    m = join(elements(b.file).map(e => e.mesh)),
    g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(m.positions, 3));
  g.setIndex(new T.Uint32BufferAttribute(m.indices, 1));
  const tree = new MeshBVH(g),
    ray = new T.Ray(),
    vec = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    down = new T.Vector3(0, -1, 0);
  function distance(x, y, z, dir, hi) {
    ray.origin.set(x, y, z);
    ray.direction.copy(dir);
    return tree.raycastFirst(ray, T.DoubleSide, 0, hi)?.distance ?? Infinity;
  }
  const levels = new Map(),
    sectors = {},
    step = 3,
    results = [],
    samples = [];
  let withheld = 0;
  for (const room of b.rooms) for (const floor of room.floors) {
    const domain = boundary(floor.rings),
      pts = floor.rings.flat(),
      xs = pts.map(p => p[0]),
      zs = pts.map(p => p[1]);
    const y = floor.level,
      key = y.toFixed(2);
    if (!levels.has(key)) levels.set(key, new Map());
    const map = levels.get(key);
    for (let i = Math.ceil(Math.min(...xs) / step); i * step <= Math.max(...xs); i++) for (let j = Math.ceil(Math.min(...zs) / step); j * step <= Math.max(...zs); j++) {
      const x = i * step,
        z = j * step;
      if (!domain.inside(x, z) || map.has(i + ',' + j)) continue;
      const support = distance(x, y + .12, z, down, .25),
        height = distance(x, y + .12, z, up, 85) + .12;
      if (!Number.isFinite(support) || height < 7 || !Number.isFinite(height)) {
        withheld++;
        continue;
      }
      map.set(i + ',' + j, {
        i,
        j,
        x,
        z,
        y,
        h: height,
        id: room.id,
        program: floor.program
      });
    }
  }
  for (const [level, map] of levels) {
    const seen = new Set(),
      groups = [];
    let clearRays = 0,
      rays = 0,
      reach = 0,
      doubleArea = 0,
      doubleVolume = 0,
      availableAir = 0,
      distinct = 0;
    function line(a, b) {
      const d = vec.set(b.x - a.x, 0, b.z - a.z),
        length = d.length();
      return length > 0 && distance(a.x, a.y + 5.2, a.z, d.normalize(), length - .03) === Infinity;
    }
    for (const [id, p] of map) {
      availableAir += p.h * step ** 2;
      if (p.h >= 16) {
        doubleArea += step ** 2;
        doubleVolume += p.h * step ** 2;
      }
      if (seen.has(id)) continue;
      const q = [p];
      seen.add(id);
      let volume = 0;
      for (let k = 0; k < q.length; k++) {
        const a = q[k];
        volume += a.h * step ** 2;
        for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const kk = [a.i + dx, a.j + dz].join(','),
            n = map.get(kk);
          if (n && !seen.has(kk) && line(a, n)) {
            seen.add(kk);
            q.push(n);
          }
        }
      }
      for (const v of q) samples.push([v.x, r3(v.y), v.z, r3(v.h), q.length * step ** 2, v.id]);
      groups.push({
        area: q.length * step ** 2,
        volume: r3(volume)
      });
    }
    const pts = [...map.values()];
    for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 128))) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j += Math.max(1, Math.floor(pts.length / 91))) {
        const b = pts[j],
          len = Math.hypot(a.x - b.x, a.z - b.z);
        if (len > 90 || len < 5) continue;
        rays++;
        if (line(a, b)) {
          clearRays++;
          reach = Math.max(reach, len);
          if (a.id !== b.id) distinct++;
        }
      }
    }
    groups.sort((a, b) => b.area - a.area);
    results.push({
      level: +level,
      covered: pts.length * step ** 2,
      largest: groups[0]?.area ?? 0,
      largestAir: groups[0]?.volume ?? 0,
      clearAir: r3(availableAir),
      doubleArea,
      doubleVolume: r3(doubleVolume),
      rays,
      clearRays,
      interRoomRays: distinct,
      reach: r3(reach),
      components: groups.length
    });
  }
  fs.writeFileSync(path.join(out, name + '-samples.json'), JSON.stringify(samples));
  g.dispose();
  const schedule = new Map(),
    landscape = {};
  for (const r of b.rooms) {
    for (const d of r.floors) {
      const key = d.level.toFixed(2),
        s = schedule.get(key) ?? {
          level: +key,
          gross: 0,
          net: 0,
          core: 0,
          services: 0,
          aisle: 0,
          unclassified: 0
        };
      for (const k of ['net', 'core', 'services', 'aisle']) s[k] += d[k] ?? 0;
      s.gross += d.area;
      if (d.core == null) s.unclassified += d.area - d.net;
      sectors[d.program] = (sectors[d.program] ?? 0) + d.net;
      schedule.set(key, s);
    }
    for (const d of r.garden) landscape[d.classification] = (landscape[d.classification] ?? 0) + d.area;
  }
  const rows = [...schedule.values()].sort((a, b) => a.level - b.level).map(s => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, r3(v)])));
  return {
    name,
    levels: results,
    schedule: rows,
    sectors,
    landscape,
    withheldSamples: withheld,
    method: 'Interior slabs measured from disjoint developed plan contours at each physical elevation. Residual source fabric has no additional credited GFA. The independent 3 ft lattice reports supported and sheltered samples with ≥7 ft clear height, eye-height connectivity and ≥16 ft clear columns. These area/volume samples do not apply the approved local width/connected-footprint grading tests. Partitions, shafts, services and aisles are excluded from net where identified. Previously combined 2A.1 allowances remain unclassified.'
  };
}
const buildings = ['Northern', 'Southern'].map(survey);
fs.writeFileSync(path.join(out, 'Schedule.json'), JSON.stringify(buildings));
console.log(buildings.map(b => [b.name, b.levels.length, b.schedule.reduce((s, f) => s + f.gross, 0)]));
