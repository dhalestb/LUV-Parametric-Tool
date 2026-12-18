const fs = require('node:fs');
const path = require('node:path');
const THREE = require('three');
const {
  MeshBVH
} = require('three-mesh-bvh');
const {
  boundary
} = require('../articulation-height-review.cjs');
const {
  out,
  join,
  r3
} = require('./model.cjs');
const {
  elements
} = require('./inspect.cjs');
const read = file => JSON.parse(fs.readFileSync(path.join(out, file), 'utf8'));
const totals = read('Schedule.json');
const site = read('Site.json');
const sum = (rows, key) => r3(rows.reduce((total, row) => total + row[key], 0));
const sector = 'Tenant workspace';
const lobby = 'Public reception and shared street frontage';
const commons = 'Shared gathering and collaboration';
const mixed = 'Technology and forum, mixed use';
function use(room) {
  if (room.field === 'N001') return mixed;
  if (room.program !== 'shared') return sector;
  if (room.kind === 'street frontage') return lobby;
  return commons;
}

// Upper floors and the site public way have different elevations. Test overhead
// at each outdoor surface. Exclude planting and furniture from structural cover.
function shelter(building, zones) {
  const architecture = elements(building.file).filter(item => !['landscape', 'guard'].includes(item.role) && !['leaf', 'canopy', 'soil', 'guard'].includes(item.material));
  const mesh = join(architecture.map(item => item.mesh));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(mesh.positions, 3));
  geometry.setIndex(new THREE.Uint32BufferAttribute(mesh.indices, 1));
  const tree = new MeshBVH(geometry);
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  const results = [];
  for (const zone of zones) {
    const ring = boundary(zone.rings);
    const points = zone.rings.flat();
    const xs = points.map(p => p[0]),
      zs = points.map(p => p[1]);
    let covered = 0,
      open = 0,
      restricted = 0;
    for (let x = Math.ceil(Math.min(...xs)); x <= Math.max(...xs); x++) {
      for (let z = Math.ceil(Math.min(...zs)); z <= Math.max(...zs); z++) {
        if (!ring.inside(x, z)) continue;
        ray.origin.set(x, zone.level + 0.12, z);
        const hit = tree.raycastFirst(ray, THREE.DoubleSide, 0, 90);
        if (!hit) open++;else if (hit.distance + .12 < 7) restricted++;else covered++;
      }
    }
    results.push({
      id: zone.id,
      assignedArea: r3(zone.area),
      covered,
      open,
      restricted
    });
  }
  geometry.dispose();
  return results;
}
const buildings = totals.map(schedule => {
  const b = read(schedule.name + '.json');
  const areaByUse = {};
  for (const room of b.rooms) {
    const key = use(room);
    for (const floor of room.floors) areaByUse[key] = (areaByUse[key] ?? 0) + floor.net;
  }
  const exterior = shelter(b, [{
    id: 'Public way',
    level: b.datum + 1,
    area: b.schedule.publicWay,
    rings: b.schedule.wayRings
  }, ...b.rooms.flatMap(r => r.garden.filter(g => g.classification !== 'planted').map(g => ({
    ...g,
    id: r.id + '/' + g.id
  })))]);
  const accounting = Object.fromEntries(Object.entries(areaByUse).map(([k, v]) => [k, r3(v)]));
  const physical = Object.fromEntries(['covered', 'clearAir', 'doubleArea', 'doubleVolume', 'clearRays', 'rays'].map(k => [k, sum(schedule.levels, k)]));
  return {
    name: schedule.name,
    accounting,
    exterior,
    physical,
    largestConnected: Math.max(...schedule.levels.map(f => f.largest)),
    longestSightline: Math.max(...schedule.levels.map(f => f.reach)),
    confirmedGathering: null,
    reachableFromConfirmed: null
  };
});
const combined = Object.fromEntries(Object.keys(buildings[0].physical).map(k => [k, r3(buildings.reduce((v, b) => v + b.physical[k], 0))]));
const report = {
  buildings,
  combined,
  sharedSite: site.layers.map(({
    id,
    area,
    classification
  }) => ({
    id,
    area,
    classification
  })),
  physicalMethod: 'Supported, covered 3 ft samples at individual elevations. Clear eye-height rays are pooled by trial count. Connectivity and maximum reach are local to a floor within one building.',
  areaMethod: 'Exclusive net-use groups assigned to complete rooms. Shared street-front rooms serve as the reception and welcome area. The N001 forum and workspaces have a mixed allocation. Aisles, core and services appear separately in Schedule.json.',
  exteriorMethod: 'One sample per square foot of assigned public way and outdoor hardscape. Vertical ray to the built shelter measures overhead cover; under 7 ft of clearance is reported separately. Individual canopy blades count where struck. Shared court quantities are outside both parcels.'
};
fs.writeFileSync(path.join(out, 'Whole-campus.json'), JSON.stringify(report));
console.log(JSON.stringify(buildings.map(b => ({
  name: b.name,
  net: b.accounting,
  physical: b.physical,
  exterior: ['covered', 'open', 'restricted'].map(k => sum(b.exterior, k)),
  largest: b.largestConnected,
  reach: b.longestSightline
}))));
