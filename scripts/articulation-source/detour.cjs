const T = require('three'),
  {
    MeshBVH
  } = require('three-mesh-bvh'),
  {
    join
  } = require('../articulation-campus/model.cjs');
function planner(items) {
  const m = join(items.map(e => e.mesh)),
    g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(m.positions, 3));
  g.setIndex(new T.Uint32BufferAttribute(m.indices, 1));
  const tree = new MeshBVH(g),
    ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0)),
    box = new T.Box3();
  function foot(x, z, y) {
    ray.origin.set(x, y + 1.05, z);
    const h = tree.raycastFirst(ray, T.DoubleSide, 0, 2.08);
    if (!h || Math.abs(h.face.normal.y) < .82) return null;
    return [x, h.point.y, z];
  }
  function edge(a, b) {
    if (Math.abs(a[1] - b[1]) > .63) return false;
    const y = Math.max(a[1], b[1]);
    box.min.set(Math.min(a[0], b[0]) - .76, y + .68, Math.min(a[2], b[2]) - .76);
    box.max.set(Math.max(a[0], b[0]) + .76, y + 6.64, Math.max(a[2], b[2]) + .76);
    return !tree.shapecast({
      intersectsBounds: b => b.intersectsBox(box),
      intersectsTriangle: t => box.intersectsTriangle(t)
    });
  }
  return line => {
    const a = line[0],
      end = line.at(-1),
      start = foot(a[0], a[2], a[1] - 5.2),
      finish = foot(end[0], end[2], end[1] - 5.2);
    if (!start || !finish) return null;
    const grid = new Map(),
      closed = new Set(),
      todo = [],
      prev = new Map(),
      cost = new Map(),
      pitch = .75;
    function node(i, j) {
      const key = i + ',' + j;
      if (grid.has(key)) return grid.get(key);
      const x = start[0] + i * pitch,
        z = start[2] + j * pitch;
      let min = Infinity,
        y = start[1];
      for (let k = 1; k < line.length; k++) {
        const u = line[k - 1],
          v = line[k],
          dx = v[0] - u[0],
          dz = v[2] - u[2],
          t = Math.max(0, Math.min(1, ((x - u[0]) * dx + (z - u[2]) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(x - u[0] - t * dx, z - u[2] - t * dz);
        if (d < min) {
          min = d;
          y = u[1] + (v[1] - u[1]) * t - 5.2;
        }
      }
      const p = min <= 13 ? foot(x, z, y) : null,
        v = p && edge(p, p) ? {
          key,
          i,
          j,
          p,
          offset: min
        } : null;
      grid.set(key, v);
      return v;
    }
    const first = node(0, 0);
    if (!first) return null;
    cost.set(first.key, 0);
    todo.push({
      ...first,
      score: 0
    });
    while (todo.length) {
      todo.sort((a, b) => b.score - a.score);
      const cur = todo.pop();
      if (closed.has(cur.key)) continue;
      closed.add(cur.key);
      if (Math.hypot(cur.p[0] - finish[0], cur.p[2] - finish[2]) < 1.15 && edge(cur.p, finish)) {
        const pts = [finish, cur.p];
        let v = cur;
        while (prev.has(v.key)) {
          v = prev.get(v.key);
          pts.push(v.p);
        }
        return pts.reverse().map(p => [p[0], p[1] + 5.2, p[2]]);
      }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const n = node(cur.i + di, cur.j + dj);
        if (!n || closed.has(n.key) || !edge(cur.p, n.p)) continue;
        const d = cost.get(cur.key) + Math.hypot(di, dj) * pitch + .035 * n.offset;
        if (d >= (cost.get(n.key) ?? Infinity)) continue;
        cost.set(n.key, d);
        prev.set(n.key, cur);
        todo.push({
          ...n,
          score: d + Math.hypot(n.p[0] - finish[0], n.p[2] - finish[2])
        });
      }
    }
    return null;
  };
}
module.exports = {
  planner
};
