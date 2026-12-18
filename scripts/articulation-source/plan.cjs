// Scan the even-odd boundary of a measured floor in its own principal direction.
// Each interval represents actual floor, including holes and disconnected islands.
const {
  axes
} = require('../articulation-campus/layout.cjs');
function stations(rings, pitch = 3) {
  const points = rings.flat();
  if (!points.length) return [];
  const x = points.reduce((s, p) => s + p[0], 0) / points.length,
    z = points.reduce((s, p) => s + p[1], 0) / points.length;
  let xx = 0,
    zz = 0,
    xz = 0;
  for (const [a, b] of points) {
    xx += (a - x) ** 2;
    zz += (b - z) ** 2;
    xz += (a - x) * (b - z);
  }
  const angle = .5 * Math.atan2(2 * xz, xx - zz),
    ax = axes(x, z, angle);
  const local = rings.map(r => r.map(p => ax.local(...p))),
    us = local.flat().map(p => p[0]);
  const start = Math.min(...us),
    end = Math.max(...us),
    rows = [];
  for (let u = start + pitch / 2; u < end; u += pitch) {
    const hits = [];
    for (const ring of local) for (let i = 0; i < ring.length; i++) {
      const [a, b] = ring[i],
        [c, d] = ring[(i + 1) % ring.length];
      if (a <= u !== c <= u) hits.push(b + (d - b) * (u - a) / (c - a));
    }
    hits.sort((a, b) => a - b);
    const segments = [];
    for (let j = 1; j < hits.length; j += 2) {
      const lo = hits[j - 1],
        hi = hits[j];
      if (hi - lo > .05) segments.push({
        u,
        lo,
        hi,
        w: hi - lo,
        point: t => ax.world(u, lo + t * (hi - lo)),
        ax,
        angle
      });
    }
    rows.push(segments);
  }
  return rows;
}
function chains(rows, minWidth, pitch = 3) {
  const result = [];
  let active = [];
  for (const row of rows) {
    const next = [];
    for (const s of row.filter(s => s.w >= minWidth)) {
      const match = active.filter(run => !next.includes(run)).map(run => ({
        run,
        overlap: Math.min(run.at(-1).hi, s.hi) - Math.max(run.at(-1).lo, s.lo)
      })).filter(v => v.overlap >= Math.min(1.5, minWidth / 2)).sort((a, b) => b.overlap - a.overlap)[0];
      if (match) {
        match.run.push(s);
        next.push(match.run);
      } else {
        const run = [s];
        next.push(run);
        result.push(run);
      }
    }
    active = next;
  }
  return result.filter(run => run.length * pitch >= 5).sort((a, b) => b.length - a.length);
}
function ribbon(f, run, sideA, sideB) {
  return f.rings([[...run.map(s => s.point(sideA(s))), ...run.slice().reverse().map(s => s.point(sideB(s)))]]);
}
function disk(f, p, r, n = 12) {
  return f.rings([Array.from({
    length: n
  }, (_, j) => [p[0] + r * Math.cos(j * 2 * Math.PI / n), p[1] + r * Math.sin(j * 2 * Math.PI / n)])]);
}
function polygonBox(f, ax, u, v, width, depth) {
  return f.rings([[[u - width / 2, v - depth / 2], [u + width / 2, v - depth / 2], [u + width / 2, v + depth / 2], [u - width / 2, v + depth / 2]].map(p => ax.world(...p))]);
}
function insidePath(rings, from, to) {
  const {
      boundary
    } = require('../articulation-height-review.cjs'),
    d = boundary(rings),
    pitch = 2.5;
  const points = rings.flat(),
    xmin = Math.min(...points.map(p => p[0])),
    zmin = Math.min(...points.map(p => p[1]));
  const cells = new Map();
  for (let i = 0; xmin + i * pitch <= Math.max(...points.map(p => p[0])); i++) for (let j = 0; zmin + j * pitch <= Math.max(...points.map(p => p[1])); j++) {
    const p = [xmin + i * pitch, zmin + j * pitch];
    if (d.inside(...p)) cells.set(i + ',' + j, {
      i,
      j,
      p,
      prev: null
    });
  }
  if (!cells.size) return [from, to];
  const nearest = t => Array.from(cells.values()).reduce((a, b) => Math.hypot(...b.p.map((v, k) => v - t[k])) < Math.hypot(...a.p.map((v, k) => v - t[k])) ? b : a);
  const start = nearest(from),
    end = nearest(to),
    queue = [start];
  start.prev = start;
  for (let k = 0; k < queue.length && !end.prev; k++) {
    const c = queue[k];
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const v = cells.get(c.i + i + ',' + (c.j + j));
      if (!v || v.prev) continue;
      v.prev = c;
      queue.push(v);
    }
  }
  if (!end.prev) throw Error('Disconnected source frontage');
  const path = [end.p];
  for (let c = end; c !== start;) {
    c = c.prev;
    path.push(c.p);
  }
  path.reverse();
  const clear = (a, b) => {
    const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]));
    for (let i = 1; i < n; i++) if (!d.inside(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false;
    return true;
  };
  const result = [from, path[0]];
  for (let i = 0; i < path.length - 1;) {
    let j = path.length - 1;
    while (j > i + 1 && !clear(path[i], path[j])) j--;
    result.push(path[j]);
    i = j;
  }
  result.push(to);
  return result.filter((p, i, arr) => !i || Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) > .02);
}
module.exports = {
  stations,
  chains,
  ribbon,
  disk,
  polygonBox,
  insidePath
};
