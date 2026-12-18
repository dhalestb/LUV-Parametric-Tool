const T = require('three');
const {
  verifyRoutes
} = require('../articulation-campus/validation.cjs');
// Survey lateral alternatives across the actual treads at a tight interval. Each accepted step has clearance and bearing on the exported model.
function findWalk(mesh, route) {
  const stations = [],
    step = .55,
    head = 5.2;
  const origin = new T.Vector3(),
    next = new T.Vector3(),
    d = new T.Vector3();
  for (let j = 1; j < route.points.length; j++) {
    origin.fromArray(route.points[j - 1]);
    next.fromArray(route.points[j]);
    d.subVectors(next, origin);
    const planar = Math.hypot(d.x, d.z);
    if (planar < .01) continue;
    const count = Math.ceil(d.length() / step);
    for (let i = j === 1 ? 0 : 1; i <= count; i++) {
      const p = origin.clone().lerp(next, i / count);
      stations.push({
        p,
        side: [-d.z / planar, d.x / planar]
      });
    }
  }
  if (stations.length < 2) return null;
  const ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0)),
    box = new T.Box3(),
    delta = new T.Vector3();
  function clear(a, b) {
    const y = Math.max(a.y, b.y) - head;
    box.min.set(Math.min(a.x, b.x) - .76, y + .685, Math.min(a.z, b.z) - .76);
    box.max.set(Math.max(a.x, b.x) + .76, y + 6.62, Math.max(a.z, b.z) + .76);
    return !mesh.tree.shapecast({
      intersectsBounds: v => v.intersectsBox(box),
      intersectsTriangle: t => box.intersectsTriangle(t)
    });
  }
  let prev = [];
  for (let j = 0; j < stations.length; j++) {
    const {
      p,
      side
    } = stations[j];
    const row = [];
    for (let i = -10; i <= 10; i++) {
      if ((!j || j === stations.length - 1) && Math.abs(i) > 2) continue;
      const x = p.x + i * .52 * side[0],
        z = p.z + i * .52 * side[1];
      ray.origin.set(x, p.y - head + 1.02, z);
      const hit = mesh.tree.raycastFirst(ray, T.DoubleSide, 0, 2.03);
      if (!hit || Math.abs(hit.face.normal.y) < .74) continue;
      const v = new T.Vector3(x, hit.point.y + head, z);
      if (!clear(v, v)) continue;
      if (!j) {
        row.push({
          v,
          cost: Math.abs(i) * .3
        });
        continue;
      }
      let best;
      for (const q of prev) {
        if (Math.abs(v.y - q.v.y) > .66 || Math.hypot(v.x - q.v.x, v.z - q.v.z) > 1.26) continue;
        const cost = q.cost + q.v.distanceTo(v) + Math.abs(i) * .009;
        if ((!best || cost < best.cost) && clear(q.v, v)) best = {
          v,
          prev: q,
          cost
        };
      }
      if (best) row.push(best);
    }
    if (!row.length) return detour(mesh, route);
    prev = row;
  }
  let end = prev.reduce((a, b) => a.cost < b.cost ? a : b),
    pts = [];
  while (end) {
    pts.push(end.v.toArray());
    end = end.prev;
  }
  const verified = verifyRoutes(mesh.items, [{
    ...route,
    points: pts.reverse()
  }], true)[0];
  return verified.complete ? {
    ...verified,
    adjustedCenterline: true
  } : detour(mesh, route);
}
function detour(mesh, route) {
  const start = route.points[0],
    end = route.points.at(-1),
    pitch = .9;
  const plan = route.points,
    ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0)),
    body = new T.Box3();
  const heights = new Map(),
    seen = new Map(),
    queue = [];
  function clear(a, b) {
    const z = Math.max(a[1], b[1]) - 5.2;
    body.min.set(Math.min(a[0], b[0]) - .75, z + .69, Math.min(a[2], b[2]) - .75);
    body.max.set(Math.max(a[0], b[0]) + .75, z + 6.61, Math.max(a[2], b[2]) + .75);
    return !mesh.tree.shapecast({
      intersectsBounds: v => v.intersectsBox(body),
      intersectsTriangle: t => body.intersectsTriangle(t)
    });
  }
  function levels(i, j) {
    const key = i + ',' + j;
    if (heights.has(key)) return heights.get(key);
    const x = start[0] + i * pitch,
      z = start[2] + j * pitch;
    let distance = Infinity,
      y = 0;
    for (let k = 1; k < plan.length; k++) {
      const a = plan[k - 1],
        b = plan[k],
        dx = b[0] - a[0],
        dz = b[2] - a[2];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1))),
        d = Math.hypot(x - a[0] - t * dx, z - a[2] - t * dz);
      if (d < distance) {
        distance = d;
        y = a[1] + (b[1] - a[1]) * t;
      }
    }
    const results = [];
    if (distance < (route.name.includes('garden connection') ? 60 : 30)) {
      ray.origin.set(x, y, z);
      const hits = mesh.tree.raycast(ray, T.DoubleSide, .35, 10.8).sort((a, b) => a.distance - b.distance);
      for (const h of hits) {
        const p = [x, h.point.y + 5.2, z];
        if (h.face.normal.y > .78 && Math.abs(p[1] - y) < 4.65 && !results.some(q => Math.abs(q[1] - p[1]) < .12) && clear(p, p)) results.push(p);
      }
    }
    heights.set(key, results);
    return results;
  }
  const metric = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.1, a[2] - b[2]);
  function push(i, j, p, cost, prev) {
    const key = [i, j, Math.round(p[1] * 10)].join(':'),
      estimate = cost + metric(p, end);
    if ((seen.get(key) ?? Infinity) <= cost) return;
    seen.set(key, cost);
    let lo = 0,
      hi = queue.length;
    while (lo < hi) {
      const mid = lo + hi >> 1;
      if (queue[mid].estimate > estimate) lo = mid + 1;else hi = mid;
    }
    queue.splice(lo, 0, {
      i,
      j,
      p,
      cost,
      estimate,
      prev,
      key
    });
  }
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of levels(i, j)) if (metric(p, start) < 1.5) push(i, j, p, metric(p, start), null);
  for (let checks = 0; queue.length && checks < 80000; checks++) {
    const q = queue.pop();
    if (q.cost !== seen.get(q.key)) continue;
    if (metric(q.p, end) < 1.45) {
      const pts = [];
      for (let v = q; v; v = v.prev) pts.push(v.p);
      const proof = verifyRoutes(mesh.items, [{
        ...route,
        points: pts.reverse()
      }], true)[0];
      if (proof.complete) return {
        ...proof,
        adjustedCenterline: true
      };
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const i = q.i + dx,
        j = q.j + dz;
      for (const p of levels(i, j)) {
        if (Math.abs(p[1] - q.p[1]) > .65 || !clear(q.p, p)) continue;
        push(i, j, p, q.cost + metric(q.p, p), q);
      }
    }
  }
  return null;
}
function connectGarden(mesh, route, garden, existing) {
  const len = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
  const goal = route.points.at(-1);
  if (!garden?.complete || !existing.points.length) return null;
  const spine = [...existing.points];
  if (len(spine[0], goal) < len(spine.at(-1), goal)) spine.reverse();
  if (len(spine.at(-1), goal) > 1.6) return null;
  const samples = [];
  for (let i = 1; i < garden.points.length; i++) {
    const a = garden.points[i - 1],
      b = garden.points[i],
      n = Math.max(1, Math.ceil(len(a, b) / 1.8));
    for (let j = 0; j <= n; j++) samples.push(a.map((v, k) => v + (b[k] - v) * j / n));
  }
  const options = [];
  for (const a of samples) for (let i = 0; i < Math.min(16, spine.length - 1); i++) {
    const b = spine[i],
      d = len(a, b);
    if (d > 22 || Math.abs(a[1] - b[1]) > 3 || len(a, route.points[0]) > 22 || len(b, spine[0]) > 20) continue;
    options.push({
      a,
      b,
      i,
      d
    });
  }
  options.sort((a, b) => a.d - b.d);
  // Find a lateral landing on the same garden tread, then prove its connection all the way to the original gallery stair.
  const down=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),box=new T.Box3();
  function traverse(points){
    let last;
    for(let k=1;k<points.length;k++){
      const a=points[k-1],b=points[k],n=Math.max(1,Math.ceil(len(a,b)/.70));
      for(let j=k===1?0:1;j<=n;j++){
        const p=a.map((v,t)=>v+(b[t]-v)*j/n);
        down.origin.set(p[0],p[1]-5.2+1.05,p[2]);const h=mesh.tree.raycastFirst(down,T.DoubleSide,0,2.08);
        if(!h)return false;
        const y=h.point.y;if(last&&Math.abs(y-last[1])>.665)return false;
        const from=last??[p[0],y,p[2]],z=Math.max(from[1],y);
        box.min.set(Math.min(from[0],p[0])-.73,z+.69,Math.min(from[2],p[2])-.73);
        box.max.set(Math.max(from[0],p[0])+.73,z+6.61,Math.max(from[2],p[2])+.73);
        if(mesh.tree.shapecast({intersectsBounds:b=>b.intersectsBox(box),intersectsTriangle:t=>box.intersectsTriangle(t)}))return false;
        last=[p[0],y,p[2]];
      }
    }return true;
  }
  for(const {a,b,i,d} of options){
    const dx=(b[0]-a[0])/(d||1),dz=(b[2]-a[2])/(d||1);
    for(const across of [0,1.5,-1.5,3,-3,5,-5,7,-7,10,-10]){
      for(const t of [.5,.23,.77]){
        const p=a.map((v,k)=>v+(b[k]-v)*t);p[0]-=dz*across;p[2]+=dx*across;
        down.origin.set(p[0],p[1]-5.2+2.25,p[2]);const hit=mesh.tree.raycastFirst(down,T.DoubleSide,0,4.5);
        if(!hit)continue;p[1]=hit.point.y+5.2;
        if(!traverse([a,p,b]))continue;
        const pair=verifyRoutes(mesh.items,[{...route,points:[a,p,b,...spine.slice(i+1)]}],true)[0];
        if(pair.complete)return {...pair,adjustedCenterline:true,junction:a};
      }
    }
  }
  for (const {
    a,
    b,
    i
  } of options.slice(0, 30)) {
    const direct = {
      ...route,
      points: [a, b, ...spine.slice(i + 1)]
    };
    const straight = verifyRoutes(mesh.items, [direct], true)[0];
    if (straight.complete) return {
      ...straight,
      adjustedCenterline: true,
      junction: a
    };
    const jog = detour(mesh, {
      ...route,
      points: [a, b]
    });
    if (!jog) continue;
    const joined = verifyRoutes(mesh.items, [{
      ...route,
      points: [a, ...jog.points, b, ...spine.slice(i + 1)]
    }], true)[0];
    if (joined.complete) return {
      ...joined,
      adjustedCenterline: true,
      junction: a
    };
  }
  return null;
}
module.exports = {
  findWalk,
  connectGarden
};
