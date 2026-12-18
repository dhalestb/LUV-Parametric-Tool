const fs = require('node:fs');
const path = require('node:path');
const THREE = require('three');
const {
  MeshBVH
} = require('three-mesh-bvh');
const {
  base,
  survey
} = require('../articulation-refinement-solids.cjs');
const {
  elements
} = require('../articulation-campus/inspect.cjs');
const {
  out: campus,
  join
} = require('../articulation-campus/model.cjs');
const purpose = {
  'room-within-volume': 'Suspended occupied project room, original supports and open hall',
  'flat-deep-plan-plate': 'Continuous work plates, fabrication and studio overlooks',
  'linear-edge-gallery': 'Longitudinal occupied gallery, upper pedestrian garden and circulation',
  'vertical-walls': 'Open performance terraces, stepped circulation and planted gathering areas',
  'vertical-void-lobby': 'Entrance and open sectional relationships',
  'compressed-sequential-lobby': 'Sequential arrival and exhibition',
  'linear-gallery-lobby': 'Daylit gallery and shared arrival'
};
function scan(file, regions) {
  const merged = join(elements(path.relative(campus, file)).map(e => e.mesh));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(merged.positions, 3));
  g.setIndex(new THREE.Uint32BufferAttribute(merged.indices, 1));
  const bvh = new MeshBVH(g, {
    indirect: true
  });
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  try {
    return regions.map(field => {
      const result = {
        sampled: field.cells.length,
        bearing: 0,
        covered7ft: 0,
        covered16ft: 0,
        low: 0,
        openSky: 0,
        noMatchingFloor: 0
      };
      const elevations = new Map(field.walk.map(([x, y, z]) => [[x, z].join('/'), y - .6]));
      for (const [gx, gz] of field.cells) {
        const x = gx * 5,
          z = gz * 5;
        const reference = elevations.get([x, z].join('/')) ?? field.center[1];
        ray.origin.set(x, field.center[1] + 100, z);
        const hits = bvh.raycast(ray, THREE.DoubleSide).sort((a, b) => a.point.y - b.point.y);
        const support = hits.filter(h => h.face.normal.y > .83 && Math.abs(h.point.y - reference) <= 2).sort((a, b) => Math.abs(a.point.y - reference) - Math.abs(b.point.y - reference))[0];
        if (!support) {
          result.noMatchingFloor++;
          continue;
        }
        result.bearing++;
        const above = hits.find(h => h.point.y > support.point.y + .06);
        if (!above) {
          result.openSky++;
          continue;
        }
        const clear = above.point.y - support.point.y;
        if (clear < 7) result.low++;else result.covered7ft++;
        if (clear >= 16) result.covered16ft++;
      }
      return result;
    });
  } finally {
    g.dispose();
  }
}
function run(name) {
  const out = path.join(base, 'production-2b1/v1');
  const model = JSON.parse(fs.readFileSync(path.join(out, name + '.json')));
  const fields = survey.clusters.find(c => c.id === model.parent).regions;
  const before = scan(path.join(out, name + '-original.glb'), fields);
  const after = scan(path.join(out, model.file), fields);
  const ledger = new Map(model.ledger.map(e => [e.id, e]));
  const records = fields.map((field, i) => {
    const ids = new Set(field.sources);
    const source = field.sources.map(id => ledger.get(id)).filter(Boolean);
    const fitted = model.additions.filter(e => ids.has(e.source));
    return {
      id: field.id,
      typology: field.typology,
      purpose: purpose[field.typology],
      center: field.center,
      condition: field.condition,
      area: field.area,
      neighbours: field.neighbours,
      sourceCellSpacingFeet: 5,
      originalPlanCells: field.cells,
      sourceLetters: field.letters,
      nearbyTypes: field.nearby,
      sources: field.sources,
      mapped: source.length,
      edited: source.filter(s => s.operations.length).length,
      operations: source.filter(s => s.operations.length),
      fitted: fitted.map(e => ({
        id: e.id,
        source: e.source,
        role: e.role,
        material: e.material
      })),
      originalSurvey: before[i],
      developedSurvey: after[i]
    };
  });
  fs.writeFileSync(path.join(out, name + '-fields.json'), JSON.stringify(records));
  console.log(name, records.length, 'inherited fields compared on the original cell coordinates');
}
run(process.argv[2]);
