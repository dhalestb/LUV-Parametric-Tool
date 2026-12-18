import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import ManifoldModule, { type Manifold } from "manifold-3d/manifold.js";
import { arrangeIntersectingOfficeLetters } from "./officeLetterIntersections";
import { arrangeOfficeLetters } from "./workspace-rules/open-hall-workspace";
import { buildVoidEdgeGuides } from "./workspace-rules/void-edge-plate";

const field = { width: 20, depth: 20, height: 20 };
// Give all placements contact so the intersection pass leaves reference poses intact.
let solid: Manifold;
before(async () => {
  const manifold = await ManifoldModule();
  manifold.setup();
  solid = manifold.Manifold.cube([1, 1, 1]);
});
after(() => solid?.delete());

it("Composition keeps the 20 ft Open Hall grid and fixed roof across Proto-Form default changes", () => {
  const source = Array.from({ length: 16 }, (_, i) => ({
    letter: "L" as const, x: (i % 4) * 1.2, y: Math.floor(i / 4) * 1.2, z: 0,
    rx: 0, ry: 0, rz: 0, scale: 1, scaleX: 1, scaleY: 1, scaleZ: 1,
  }));
  const id = "open-hall-workspace";
  const reference = arrangeOfficeLetters(source, id, 12, undefined, {
    ...field, columnGridSpacing: 20, roofSizing: "fixed",
  });
  const result = arrangeIntersectingOfficeLetters(source, id, 12, () => solid);
  assert.deepEqual(result.officePlan?.slots, reference.officePlan?.slots);
  assert.deepEqual(result.placements, reference.placements.slice(0, source.length));
});

it("Composition accepts four opposed Void-Edge U’s in a 20 ft cube without carrying over refit data", () => {
  const guides = buildVoidEdgeGuides(field, 20, 15);
  const saved = guides.map(p => ({ ...p, voidEdgeGuideReference: { x: p.x + 1, y: p.y, rz: p.rz } }));
  const original = structuredClone(saved);
  const arrange = (source: typeof guides) =>
    arrangeIntersectingOfficeLetters(source, "void-edge-workspace", 12, () => solid).placements;
  const poses = arrange(guides);
  assert.equal(poses.length, 28);
  assert.ok(poses.every(p => !("voidEdgeGuideReference" in p)));
  assert.deepEqual(arrange(saved), poses);
  assert.deepEqual(saved, original);
});
