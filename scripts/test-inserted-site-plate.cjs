// Run with an exported Miami site settings JSON. Generation does not touch saved studies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./ts-test-register.cjs');

const root = '../src/components/polygonExperiment/';
const { formTerritory } = require(root + 'continuousFormation.ts');
const { study135 } = require(root + 'insertedSitePlate.ts');
const territory = require(root + 'territories.ts');
const { siteHeightBands } = require(root + 'compositionHeights.ts');
const registry = require(root + 'polygonRegistry.ts').default;

async function main() {
  const api = await require('manifold-3d/manifold.js').default();
  api.setup();
  territory.geometryKernel = async () => api;
  global.fetch = async url => new Response(fs.readFileSync(path.join(__dirname, '../public', new URL(url, 'http://localhost').pathname)));
  const input = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).settings;
  const rule = registry.items.find(item => item.id === 'inserted-plate');
  for (const share of [100, 25]) {
    for (const [index, zone] of input.site.zones.entries()) {
      const assignment = input.assignments[zone.id];
      for (const key of Object.keys(assignment.shares)) assignment.shares[key] = 0;
      assignment.shares['inserted-plate'] = share;
      assignment.shares['vertical-walls'] = 100 - share;
      const controls = territory.compositionControls(input.territoryByZone[zone.id].controls);
      const plan = territory.generateTerritories(api, input.site, zone, assignment, controls, 'area', registry);
      const allocated = plan.territories.find(t => t.typology === 'inserted-plate');
      const origin = allocated.label;
      const local = rings => rings.map(r => r.map(([x, z]) => [x - origin[0], z - origin[1]]));
      const owned = [];
      const own = shape => { owned.push(shape); return shape; };
      try {
        const ground = own(new api.CrossSection(local(allocated.contours), 'NonZero'));
        const permitted = own(new api.CrossSection(local(plan.permitted), 'NonZero'));
        const envelope = siteHeightBands(api, input.site, zone, null, permitted, origin, own);
        const bands = envelope.bands.filter(b => own(b.section.intersect(ground)).area() > 1e-6);
        const result = formTerritory(api, ground, origin, envelope.base, rule, await study135(), [0, 0], controls.clustering,
          envelope.zoneCap, bands, undefined, plan.seed, 5);
        own(result.solid);
        const parts = result.parts;
        const piers = parts.filter(p => p.id.includes('corner L pier'));
        const segments = parts.filter(p => p.id.includes('joined wall segment'));
        const plates = parts.filter(p => p.id.includes('inserted horizontal plate'));
        console.log(share, zone.id, { area: result.footprintArea, piers: piers.length, segments: segments.length,
          plates: plates.length, courses: new Set(segments.map(p => p.id.split('/')[1])).size });
        assert.ok(piers.length >= 4 && piers.length <= 5);
        assert.ok(result.outside < .01 && result.missing < .01);
        assert.ok(segments.length > 5 && plates.length > 1);
        assert.ok(!parts.some(p => /continuous wall band|interior wall band/.test(p.id)));
        const letters = new Map(result.letters.map(l => [l.id, l]));
        for (const p of piers) assert.equal(letters.get(p.sources[0]).letter, 'L');
        for (const p of [...segments, ...plates]) {
          assert.equal(p.sources.length, 2);
          assert.ok(p.sources.every(id => letters.has(id)));
        }
        const localMesh = mesh => {
          const coordinates = [origin[0], envelope.base, origin[1]];
          const raw = new api.Mesh({
            numProp: 3,
            vertProperties: Float32Array.from(mesh.positions, (v, i) => v - coordinates[i % 3]),
            triVerts: Uint32Array.from(mesh.indices),
          });
          raw.merge();
          const solid = own(new api.Manifold(raw));
          assert.equal(solid.status(), 'NoError');
          return solid;
        };
        const wallsAt = new Map();
        const overlap = (a, b) => own(a.intersect(b)).volume();
        for (const segment of segments) {
          const wall = localMesh(segment.mesh);
          for (const id of segment.sources) {
            const previous = wallsAt.get(id) ?? [];
            if (previous.length) assert.ok(overlap(wall, previous[0]) > .001, 'Adjacent segments join at ' + id);
            wallsAt.set(id, [...previous, wall]);
          }
        }
        for (const plate of plates) {
          const slab = localMesh(plate.mesh);
          for (const id of plate.sources) {
            assert.ok(wallsAt.get(id).some(wall => overlap(slab, wall) > .001), 'Plate bears on the wall at ' + id);
          }
        }
        const pierCenters = piers.map(p => {
          const glyph = letters.get(p.sources[0]);
          const points = glyph.mesh.positions;
          const midpoint = axis => {
            const values = points.filter((_, i) => i % 3 === axis);
            return (Math.min(...values) + Math.max(...values)) / 2;
          };
          return [midpoint(0), midpoint(2)];
        });
        for (const [i, a] of pierCenters.entries()) for (const b of pierCenters.slice(i + 1)) {
          assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 11.9, 'L piers are spaced along the site');
        }
        for (const band of bands) {
          const section = own(band.section.extrude(result.height + 1));
          const excess = own(own(result.solid.intersect(section)).trimByPlane([0, 0, 1], band.cap + .0001));
          assert.ok(excess.volume() < .001, 'The generated form clears the ' + band.role + ' height limit');
        }
        const bodies = result.solid.decompose().map(own).filter(body => body.volume() > .001);
        const territoryPieces = ground.decompose().map(own).filter(p => p.area() > .001);
        assert.equal(bodies.length, territoryPieces.length, 'One supported assembly per connected territory piece');
        for (const body of bodies) {
          assert.ok(body.boundingBox().min[2] < .001, 'No detached floating segments');
          const projection = own(body.project());
          assert.equal(territoryPieces.filter(p => own(projection.intersect(p)).area() > .01).length, 1);
        }
        if (process.argv[3]) fs.writeFileSync(path.join(process.argv[3], 'plate-' + share + '-' + zone.id + '.json'),
          JSON.stringify({ parts, letters: result.letters }));
      } finally { owned.reverse().forEach(shape => shape.delete()); }
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
