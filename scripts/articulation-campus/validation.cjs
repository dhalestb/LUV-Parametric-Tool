const T = require('three');
const {
  MeshBVH
} = require('three-mesh-bvh');
const {
  join,
  r3
} = require('./model.cjs');
// Test a swept standing envelope and its supporting surface on the assembled export geometry.
function verifyRoutes(items, paths, diagnostics = false) {
  const m = join(items.map(p => p.mesh)),
    g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(m.positions, 3));
  g.setIndex(new T.Uint32BufferAttribute(m.indices, 1));
  const tree = new MeshBVH(g, {
      maxLeafTris: 16
    }),
    box = new T.Box3(),
    ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0)),
    head = 5.2;
  function support(p) {
    ray.origin.set(p.x, p.y - head + 1.05, p.z);
    const hit = tree.raycastFirst(ray, T.DoubleSide, 0, 2.08);
    if (!hit) return null;
    return hit.point.y;
  }
  function clear(a, b, feet) {
    box.min.set(Math.min(a.x, b.x) - .72, feet + .7, Math.min(a.z, b.z) - .72);
    box.max.set(Math.max(a.x, b.x) + .72, feet + 6.6, Math.max(a.z, b.z) + .72);
    return !tree.shapecast({
      intersectsBounds: b => b.intersectsBox(box),
      intersectsTriangle: t => box.intersectsTriangle(t)
    });
  }
  const tested = [];
  for (const path of paths) {
    const failures = [];
    let runs = [],
      run = [],
      checks = 0,
      blocked = 0,
      discontinuities = 0,
      last = null;
    for (let i = 1; i < path.points.length; i++) {
      const a = new T.Vector3(...path.points[i - 1]),
        b = new T.Vector3(...path.points[i]),
        n = Math.max(1, Math.ceil(a.distanceTo(b) / .75));
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const p = a.clone().lerp(b, j / n),
          feet = support(p);
        checks++;
        if (feet == null || !clear(last ?? p, p, Math.max(feet, last ? last.y - head : feet))) {
          if (diagnostics) failures.push({point:p.toArray().map(r3), feet, reason:feet==null?'unsupported':'obstruction'});
          if (run.length > 1) runs.push(run);
          run = [];
          last = null;
          blocked++;
          continue;
        }
        p.y = feet + head;
        if (last && Math.abs(p.y - last.y) > .69) {
          discontinuities++;
          if (run.length > 1) runs.push(run);
          run = [];
        }
        run.push(p.toArray().map(r3));
        last = p;
      }
    }
    if (run.length > 1) runs.push(run);
    const length = r => r.slice(1).reduce((s, p, i) => s + Math.hypot(...p.map((v, k) => v - r[i][k])), 0);
    runs = runs.filter(r => length(r) >= 6).sort((a, b) => length(b) - length(a));
    const best = runs[0] ?? [],
      points = [];
    for (const p of best) {
      const a = points.at(-2),
        b = points.at(-1);
      if (a && b) {
        const v = new T.Vector3(...a),
          d = new T.Vector3(...p).sub(v),
          e = new T.Vector3(...b).sub(v);
        if (d.dot(e) > 0 && e.clone().cross(d).length() / Math.max(.001, d.length()) < .002) points.pop();
      }
      points.push(p);
    }
    tested.push({
      ...path,
      points,
      checks,
      blocked,
      length: r3(length(best)),
      complete: !blocked && !discontinuities && runs.length === 1,
      ...(diagnostics ? {failures} : {})
    });
  }
  g.dispose();
  return tested;
}
module.exports = {
  verifyRoutes
};
