const assert = require("node:assert/strict");
require("./ts-test-register.cjs");

const { perimeterPresets, placePerimeter, placeAtSavedMiamiPosition } = require("../src/components/siteDevelopment/perimeterPresets.ts");
const { polygonArea, polygonBounds, polygonOpen, translatePolygon, validatePolygon } = require("../src/components/siteDevelopment/geometry.ts");
const { createDefaultZone } = require("../src/components/siteDevelopment/clustering.ts");
const { emptyProject } = require("../src/components/siteDevelopment/types.ts");
const { parseProject, serializeProject } = require("../src/components/siteDevelopment/projectStore.ts");

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} differs from ${expected}`);
}

function center(points) {
  const { minX, maxX, minZ, maxZ } = polygonBounds(points);
  return [(minX + maxX) / 2, (minZ + maxZ) / 2];
}

const project = emptyProject("Perimeter preset test");
const existing = createDefaultZone([[0, 0], [40, 0], [40, 40], [0, 40]], 0);
project.zones.push(existing);
const referenceScale = 3.280839895;
const cases = [
  { id: "north", area: 53000, count: 23, saved: [1201.6361843497823, -2346.0895819227703] },
  { id: "south", area: 49000, count: 25, saved: [1195.779335805394, -1922.7602673091965] },
];

for (const { id, area, count, saved } of cases) {
  const outline = perimeterPresets[id].outline;
  const placed = placePerimeter(id, [530, -900]);
  const moved = translatePolygon(placed, 22, 15);
  assert.deepEqual(placed.at(-1), placed[0], "The placement preview is closed");
  assert.equal(polygonOpen(placed).length, count);
  close(polygonArea(placed), area);
  close(polygonArea(moved), area);
  assert.deepEqual(validatePolygon(placed), []);
  close(center(placed)[0], 530);
  close(center(placed)[1], -900);

  const uniformScale = Math.sqrt(area / polygonArea(outline));
  for (let i = 1; i < outline.length; i++) {
    for (let axis = 0; axis < 2; axis++) {
      close(placed[i][axis] - placed[0][axis], (outline[i][axis] - outline[0][axis]) * uniformScale);
    }
  }

  for (const modelScale of [referenceScale, 3.0439161698786177, 1]) {
    const restored = placeAtSavedMiamiPosition(id, modelScale);
    assert.deepEqual(validatePolygon(restored), []);
    close(polygonArea(restored), area);
    center(restored).forEach((coordinate, axis) => close(coordinate, saved[axis] * modelScale / referenceScale));
  }

  project.zones.push({
    ...createDefaultZone(polygonOpen(moved), project.zones.length),
    name: perimeterPresets[id].name,
  });
}

// Persist a user's edited coordinates without reconstructing them from a preset.
project.zones[2].polygon[0][0] += 2;
const reopened = parseProject(serializeProject(project));
assert.deepEqual(reopened.zones.map(zone => zone.polygon), project.zones.map(zone => zone.polygon));
assert.deepEqual(reopened.zones[0], existing);
assert.deepEqual(reopened.coordinates, project.coordinates);
assert.deepEqual(reopened.import, project.import);
console.log("PASS: both original perimeter shapes, exact areas, saved Miami centers, movement, and edited project round-trip");
