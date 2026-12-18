const T = require('three');
const {
  MeshBVH
} = require('three-mesh-bvh');
const {
  join,
  bounds,
  r3
} = require('../articulation-campus/model.cjs');
const {
  boundary,
  assess
} = require('../articulation-height-review.cjs');
const {
  verifyRoutes
} = require('../articulation-campus/validation.cjs');
const {
  out,
  previous,
  read,
  save,
  meshes,
  palette
} = require('./project.cjs');
function surveyMesh(items) {
  const m = join(items.map(p => p.mesh)),
    g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(m.positions, 3));
  g.setIndex(new T.Uint32BufferAttribute(m.indices, 1));
  const tree = new MeshBVH(g, {
      indirect: true,
      maxDepth: 60
    }),
    range = bounds(m),
    ray = new T.Ray();
  const lookup = new Uint32Array(m.indices.length / 3);
  let offset = 0;
  items.forEach((p, i) => {
    const n = p.mesh.indices.length / 3;
    lookup.fill(i, offset, offset + n);
    offset += n;
  });
  function hits(x, z) {
    ray.origin.set(x, range.hi[1] + 8, z);
    ray.direction.set(0, -1, 0);
    return tree.raycast(ray, T.DoubleSide).sort((a, b) => a.point.y - b.point.y);
  }
  function floor(x, z, y) {
    const all = hits(x, z);
    const foot = all.filter(h => Math.abs(h.point.y - y) < .37 && Math.abs(h.face.normal.y) > .82).sort((a, b) => b.point.y - a.point.y)[0];
    if (!foot) return {};
    const cap = all.find(h => h.point.y > foot.point.y + .09);
    return {
      foot: foot.point.y,
      height: cap ? cap.point.y - foot.point.y : Infinity,
      overhead: cap && items[lookup[cap.faceIndex]].id
    };
  }
  function view(eye, dir, max = 75) {
    ray.origin.fromArray(eye);
    ray.direction.fromArray(dir).normalize();
    return tree.raycastFirst(ray, T.DoubleSide, .04, max);
  }
  return {
    m,
    items,
    tree,
    lookup,
    floor,
    view,
    range,
    g
  };
}
function scan(mesh, region, pitch) {
  const d = boundary(region.footprint),
    p = region.footprint.flat(),
    xs = p.map(v => v[0]),
    zs = p.map(v => v[1]);
  const stats = {
      tested: 0,
      bearing: 0,
      unobstructed: 0,
      covered: 0,
      enclosed: 0,
      double: 0,
      sky: 0
    },
    spots = [];
  for (let x = Math.ceil(Math.min(...xs) / pitch) * pitch + .19; x <= Math.max(...xs); x += pitch) for (let z = Math.ceil(Math.min(...zs) / pitch) * pitch + .27; z <= Math.max(...zs); z += pitch) {
    if (!d.inside(x, z)) continue;
    stats.tested++;
    const {
      foot,
      height
    } = mesh.floor(x, z, region.level);
    if (foot == null) continue;
    stats.bearing++;
    if (height < 7 - .02) continue;
    stats.unobstructed++;
    if (!Number.isFinite(height)) {
      stats.sky++;
      continue;
    }
    stats.covered++;
    if (height >= 16) stats.double++;
    let walls = 0;
    const eye = [x, foot + 5.2, z];
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      if (mesh.view(eye, [Math.cos(a), 0, Math.sin(a)], 48)) walls++;
    }
    if (walls >= 6) {
      stats.enclosed++;
      spots.push(eye);
    }
  }
  return {
    stats: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, r3(v * pitch * pitch)])),
    spots
  };
}
function chooseCamera(mesh, r, spots) {
  const explicit = r.cameras ?? [],
    angles = [0, .6, -.6, 1.3, -1.3, 2.4, -2.4, Math.PI];
  const choices = explicit.slice(0, 20).concat(spots.filter((_, i) => i % Math.max(1, Math.floor(spots.length / 18)) === 0).slice(0, 20).map(eye => ({
    eye,
    at: [eye[0] + 12, eye[1] - .4, eye[2]]
  })));
  let best = null;
  for (const c of choices) {
    const p = c.eye,
      {
        foot,
        height
      } = mesh.floor(p[0], p[2], p[1] - 5.2);
    if (foot == null || height < 6.75) continue;
    if ([0, 1, 2, 3].some(j => mesh.view(p, [Math.cos(j * Math.PI / 2), 0, Math.sin(j * Math.PI / 2)], .67))) continue;
    const base = Math.atan2(c.at[2] - p[2], c.at[0] - p[0]);
    for (const da of angles) {
      const a = base + da;
      let score = 0,
        seen = new Set();
      for (const spread of [-.52, -.27, 0, .27, .52]) for (const dy of [-.22, -.045, .15]) {
        const h = mesh.view(p, [Math.cos(a + spread), dy, Math.sin(a + spread)], 60);
        if (!h) continue;
        const item = mesh.items[mesh.lookup[h.faceIndex]];
        score += Math.min(18, h.distance) * .014 + (h.distance < 1.7 ? -3 : 0);
        if (item.space === r.id && h.distance > 1.45) {
          seen.add(item.material);
          score += .7;
        }
      }
      score += seen.size * 1.4;
      if (!best || score > best.score) best = {
        eye: p,
        at: [p[0] + 10 * Math.cos(a), p[1] - .75, p[2] + 10 * Math.sin(a)],
        score: r3(score)
      };
    }
  }
  return best;
}
function inspect(name) {
  const m = read(out, name),
    before = read(previous, name),
    review = read(previous, 'Review');
  const items = meshes(out, m.file),
    mesh = surveyMesh(items);
  const lowerReview = review.series.filter(r => r.building === name && r.kind !== 'cinematic');
  const typology=read(out,name+'-typology');
  const promenades=typology.terraces.map(t=>{
    const top=t.tiers.at(-1);
    const points=top.walk.filter((p,i,a)=>!i || Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1])>.02);
    return {name:t.field+' · upper garden promenade',kind:'walk',source:t.field,reconstructed:true,
      points:points.map(p=>[p[0],top.level+5.2,p[1]])};
  });
  const requested = [...lowerReview, ...m.extensions,...promenades];
  const {
    findWalk,
    connectGarden
  } = require('./walks.cjs');
  const routes = verifyRoutes(items, requested, true).map((r, i) => {
    const result = !r.complete ? findWalk(mesh, requested[i]) ?? r : r;
    return {
      ...result,
      requestedPoints: requested[i].points.length,
      failures: result.failures.slice(0, 16)
    };
  });
  for (const [i, r] of routes.entries()) {
    if (r.complete || !(r.name.includes('garden connection') || r.name.includes('exterior gallery stair'))) continue;
    const garden = routes.find(g => g.source === r.source && g.reconstructed && g.name.endsWith('garden ascent'));
    const connection = connectGarden(mesh, requested[i], garden, r);
    const galleryStairs=routes.filter(p=>p.complete && p.name.includes('Lower gallery stair'));
    let checked=connection;
    if(!checked && garden?.complete && r.name.includes('exterior gallery stair') && r.points.length>3){
      const link=require('./garden-access.cjs').joinWalks(mesh,[garden],[{points:[r.points[0]]}],requested[i]);
      if(link?.complete) {
        const full=verifyRoutes(items,[{...requested[i],points:[...link.points,...r.points.slice(1)]}],true)[0];
        if(full.complete)checked={...full,joinedOnVerifiedRoutes:true};
      }
    }
    if(!checked && garden?.complete && r.name.includes('garden connection'))checked=require('./garden-access.cjs').joinWalks(mesh,[garden],galleryStairs,requested[i]);
    if (checked) routes[i] = {
      ...checked,
      requestedPoints: requested[i].points.length
    };
  }
  for (const [i,r] of routes.entries()) {
    if (r.complete || !r.name.startsWith('B · Northern · Interior')) continue;
    const p=requested[i].points;
    const alternate=require('./garden-access.cjs').joinWalks(mesh,[{points:[p[0]]}],[{points:[p.at(-1)]}],requested[i]);
    if(alternate) {routes[i]=alternate;continue;}
    // Start this interior tour on the occupied side of the restored wall. Retain the
    // complete old request and its failed samples as a separate entrance review.
    if(r.length<80 || Math.hypot(...r.points.at(-1).map((v,k)=>v-p.at(-1)[k]))>2) continue;
    const revised=verifyRoutes(items,[{...requested[i],points:r.points}],true)[0];
    if(revised.complete)routes[i]={...revised,originalRequest:requested[i].points,
      entranceReview:{oldStart:p[0],newStart:revised.points[0],blockedSamples:r.failures},
      description:'Tour begins inside the restored lower gallery. The previous approach requires a separate entrance decision.'};
  }
  const regions = m.regions.map(r => {
    const pitch = r.suspended ? .5 : 2,
      {
        stats,
        spots
      } = scan(mesh, r, pitch);
    return {
      ...r,
      cameras: undefined,
      measured: stats,
      camera: chooseCamera(mesh, r, spots)
    };
  });
  for (const r of regions) console.log(r.id, r.sector, r.measured.enclosed, r.measured.double, !!r.camera);
  const probes = before.probes.map(p => {
    const points = p.plan.flat(),
      xs = points.map(v => v[0]),
      zs = points.map(v => v[1]),
      domain = boundary(p.plan);
    const ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0));
    let samples = 0,
      supported = 0;
    const tenth = v => Math.fround(v);
    for (let x = tenth(Math.min(...xs)) + .5; x < tenth(Math.max(...xs)); x++) for (let z = tenth(Math.min(...zs)) + .5; z < tenth(Math.max(...zs)); z++) {
      if (!domain.inside(x, z)) continue;
      samples++;
      ray.origin.set(x, p.level + .08, z);
      const hit = mesh.tree.raycastFirst(ray, T.DoubleSide, 0, .3);
      if (hit && Math.abs(hit.face.normal.y) > .85) supported++;
    }
    return {
      name: p.name,
      source: p.source,
      supported,
      samples,
      height: p.height
    };
  });
  const levels = [...new Set(regions.map(r => r.level))].map(level => {
    const same = regions.filter(r => r.level === level);
    const sum = k => r3(same.reduce((a, v) => a + v.measured[k], 0));
    return {
      level,
      supported: sum('bearing'),
      open: sum('sky'),
      coveredClear: sum('covered'),
      covered16: sum('double'),
      enclosed: sum('enclosed')
    };
  });
  const checks = m.bands.map(b => {
    const a = assess(mesh.m, boundary(b.contours), b.cap, m.datum);
    return {
      region: b.role,
      cap: b.cap,
      highFaces: a.highFaces,
      maximum: a.max
    };
  });
  const fields = read(previous, name + '-fields').map(old => {
    const counts = new Map();
    let bearing = 0,
      cleared = 0;
    const cells = old.originalPlanCells;
    for (const [gx, gz] of cells) {
      const x = gx * 5,
        z = gz * 5,
        y = old.center[1],
        hit = mesh.floor(x, z, y);
      if (hit.foot == null) continue;
      bearing++;
      if (hit.height >= 7) cleared++;
      for (const r of regions) if (Math.abs(r.level - hit.foot) < .4 && boundary(r.footprint).inside(x, z)) counts.set(r.id, (counts.get(r.id) ?? 0) + 1);
    }
    const matches = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const terrace = old.sources.some(s => s.includes('site terrace'));
    const enclosed = matches.some(([id]) => regions.find(r => r.id === id)?.measured.enclosed > 0);
    let use = old.typology === 'room-within-volume' ? matches.some(([id]) => regions.find(r => r.id === id)?.suspended) ? 'Suspended occupied room' : 'Intentional open surround' : old.typology === 'vertical-walls' ? 'Terraced landscape' : terrace ? 'Exterior arrival terrace' : enclosed && cleared ? 'Developed interior floor' : /void|lobby/.test(old.typology) ? 'Lobby circulation and intentional sectional opening' : 'Unresolved architectural field';
    if (!bearing && !matches.length && !/open|landscape|Lobby/.test(use)) use = 'Unresolved architectural field';
    return {
      id: old.id,
      typology: old.typology,
      use,
      source: old.sources,
      center: old.center,
      originalCells: cells.length,
      bearing,
      cleared,
      occupiedRegions: matches.map(([id, samples]) => ({
        id,
        samples
      })),
      originalSurvey: old.originalSurvey,
      previousSurvey: old.developedSurvey
    };
  });
  save(name + '-fields', fields);
  const exterior = read(out, name + '-typology').circulation;
  save(name + '-circulation', [...before.surfaces.filter(s => ['lobby passage', 'protected open hall', 'site entrance'].includes(s.category)), ...exterior].map(s => ({
    source: s.source,
    category: s.category,
    level: s.level,
    footprint: s.rings,
    measurement: scan(mesh, {
      footprint: s.rings,
      level: s.level
    }, 2).stats
  })));
  const gardens = m.gardens.map(r => ({
    ...r,
    cameras: undefined,
    camera: chooseCamera(mesh, r, []),
    plantingFt2: r3(r.beds.reduce((a, b) => a + b.area, 0))
  }));
  save(name + '-measure', {
    name,
    levels,
    checks,
    regions,
    gardens,
    probes,
    routes,
    fieldCount: fields.length
  });
  console.log('Walks', routes.map(r => [r.name, r.complete, r.length, r.blocked]).filter(r => !r[1]), 'bearings', probes.map(p => [p.name, p.supported, p.samples]));
  mesh.g.dispose();
}
if (require.main === module) inspect(process.argv[2]);
module.exports = {
  surveyMesh,
  scan,
  chooseCamera
};
