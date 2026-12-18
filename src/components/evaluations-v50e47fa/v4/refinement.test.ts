
import assert from "node:assert/strict";
import { test } from "node:test";
import { REFINEMENT_VERSIONS } from "../descriptorVersion";
import type { DescriptorSource } from "../objDescriptorAnalysis";
import { evaluateOpenVolumeDescriptor } from "./evaluateV4";
import { createRefinedReview, refinedCentralizedResult } from "./refinedCentralized";
import { regionDiagnosticSvg } from "./architecturalRegionDiagnostics";
import { buildRefinementContext, refinementResults } from "./refinedEvaluations";
import { refinedGatheringScore } from "./spatialVerification";

type Part = { x?: number; z?: number; width: number; depth: number; height: number; open?: boolean; enclosedSides?: boolean; solid?: boolean; doorway?: boolean };

function sourceFor(parts: Part[]): DescriptorSource {
  const positions: number[] = [];
  const faces: DescriptorSource["faces"] = [];
  function box(x: number, y: number, z: number, width: number, depth: number, height: number) {
    const start = positions.length / 3;
    positions.push(x,y,z, x+width,y,z, x+width,y+depth,z, x,y+depth,z,
      x,y,z+height, x+width,y,z+height, x+width,y+depth,z+height, x,y+depth,z+height);
    for (const face of [[3,2,1,0], [4,5,6,7], [0,1,5,4], [1,2,6,5], [2,3,7,6], [3,0,4,7]]) {
      faces.push({ vertices: face.map(vertex => vertex + start) });
    }
  }
  for (const { x = 0, z = 0, width, depth, height, open, enclosedSides, solid, doorway } of parts) {
    if (solid) {
      box(x, 0, z, width, depth, height);
      continue;
    }
    box(x, 0, z - .5, width, depth, .5);
    if (!open) box(x, 0, z + height, width, depth, .5);
    if (enclosedSides) {
      box(x - .25, 0, z, .25, depth, height);
      box(x + width, 0, z, .25, depth, height);
    }
    if (doorway) {
      box(x + 16, 0, z, .4, 2, height);
      box(x + 16, 6, z, .4, depth - 6, height);
    }
  }
  return { positions, faces, up: "z", unitScale: 1 };
}

const hall = { width: 16, depth: 16, height: 18 };
function evaluate(parts: Part[]) {
  const source = sourceFor(parts);
  const ctx = buildRefinementContext(source, "geometry-control");
  const results = refinementResults(ctx, []);
  return { source, ctx, result: (id: keyof typeof REFINEMENT_VERSIONS) => {
    const result = results.find(r => r.id === id);
    assert(result?.evidence);
    return { score: result.absoluteScore, measurements: result.evidence.measurements, layers: result.evidence.layers };
  } };
}

test("Open Volume keeps published capacity and normalizes the candidate by verified covered floor", () => {
  const small = evaluate([hall]);
  const larger = evaluate([hall, { x: 24, width: 6, depth: 36, height: 10, enclosedSides: true }]);
  assert.equal(evaluateOpenVolumeDescriptor(small.source, "small").absoluteScore, 64);
  assert.equal(evaluateOpenVolumeDescriptor(larger.source, "wing").absoluteScore, 64);
  const a = small.result("openVolume"), b = larger.result("openVolume");
  assert.equal(a.score, 82);
  assert.equal(b.score.toFixed(2), "59.12");
  assert.equal(a.measurements.largestQualifyingFt2, b.measurements.largestQualifyingFt2);
  assert.equal(b.measurements.verifiedFloorFt2, 472);
  const separate = evaluate([hall, { ...hall, x: 24 }]).result("openVolume");
  assert.equal(separate.measurements.largestQualifyingFt2, 256);
  assert.equal(separate.measurements.combinedQualifyingFt2, 512);
});

test("a real doorway yields a bounded viewing region and clear arrow while a plain hall stays undivided", () => {
  const room = { width: 23, depth: 16, height: 18 };
  const divided = evaluate([{ ...room, doorway: true }]);
  const undivided = evaluate([room]);
  const view = divided.result("visuallyConnected");
  assert.equal(view.measurements.blueRegionFt2, 256);
  const arrows = view.layers.find(layer => layer.id === "ref-vc-arrows")?.arrows;
  assert.equal(arrows?.length, 1);
  assert(arrows?.every(ray => divided.ctx.ctx.grid.segmentClear(ray.a, ray.b)));
  assert.equal(view.layers.find(layer => layer.id === "ref-vc-blue")?.color, "#1293C2");
  assert.equal(undivided.result("visuallyConnected").measurements.blueRegionFt2, 90);
  assert.equal(undivided.ctx.gathering.candidates.length, 0);
  const review = createRefinedReview(undivided.ctx, { geometryHash: "plain", sourceId: "plain", filename: "plain", unit: "ft", up: "z" });
  assert.equal(review.regions.some(region => region.focalEligible), false);
  assert(divided.result("circulationActivated").score > undivided.result("circulationActivated").score);
});

test("non-occupiable roof, solid geometry, and open sky earn no credit in the refined covered-space terms", () => {
  const base = evaluate([hall]);
  const isolatedRoof = evaluate([hall, { x: 24, width: 24, depth: 16, height: 1 }]);
  const low = evaluate([{ ...hall, height: 15.75 }]);
  const sky = evaluate([{ ...hall, open: true }]);
  const solid = evaluate([{ ...hall, solid: true }]);
  assert.equal(isolatedRoof.result("circulationActivated").score, base.result("circulationActivated").score);
  assert.equal(isolatedRoof.ctx.floor.area, base.ctx.floor.area);
  assert.equal(solid.ctx.floor.area, 0);
  assert.equal(sky.ctx.floor.area, 0);
  assert.equal(low.result("verticallyIntegrated").measurements.doubleHeightFt3, 0);
  assert.equal(base.result("verticallyIntegrated").measurements.doubleHeightFt3, 4608);
});

test("Centralized shows primary destinations across levels and keeps the existing mean of scored floors", () => {
  const { ctx } = evaluate([
    { width: 23, depth: 16, height: 18, doorway: true },
    { z: 20, width: 25, depth: 16, height: 18, doorway: true },
    { z: 40, ...hall },
  ]);
  const review = createRefinedReview(ctx, { geometryHash: "three-floors", sourceId: "three-floors", filename: "three-floors", unit: "ft", up: "z" });
  const pending = refinedCentralizedResult(ctx, review);
  const floors = pending.floorResults!;
  assert.equal(floors.length, 3);
  assert.deepEqual(floors.map(floor => floor.centralized?.primaryProposal !== undefined), [true, true, false]);
  assert.equal(pending.evidence?.layers.find(layer => layer.id === "ref-ce-proposals")?.total, 2);
  assert.equal(pending.evidence?.measurements.floorsWithoutQualifyingDestinations, 1);
  assert.equal(pending.evidence?.measurements.floorsAwaitingReview, 3);
  assert(Number.isNaN(pending.absoluteScore));
  const plan = (index: number) => regionDiagnosticSvg(ctx.ctx, ctx.reconstruction, {
    levelId: ctx.ctx.field.levels.find(level => level.elevation === floors[index].level)?.id,
    reviewRegions: review.regions, centralizedFloors: floors,
  });
  assert.match(plan(0), new RegExp(">R" + floors[0].centralized?.primaryProposal + "<"));
  assert.doesNotMatch(plan(0), new RegExp(">R" + floors[1].centralized?.primaryProposal + "<"));
  assert.doesNotMatch(plan(2), />R\d+</);
  const iso = regionDiagnosticSvg(ctx.ctx, ctx.reconstruction, { isometric: true, reviewRegions: review.regions, centralizedFloors: floors });
  assert.match(iso, /3 floors · 2 primary destinations/);
  assert.match(iso, /stroke-dasharray="4 3" marker-end=/);

  const verified = structuredClone(review);
  verified.coverageConfirmed = true;
  for (const region of verified.regions) region.role = region.role === "candidate" ? "gathering" : "occupied";
  for (const connection of verified.connections) connection.state = connection.note.startsWith("Source-checked") ? "connected" : "separated";
  const graded = refinedCentralizedResult(ctx, verified);
  const floorScores = graded.floorResults!.map(floor => floor.score);
  assert(Number.isFinite(floorScores[0]) && Number.isFinite(floorScores[1]));
  assert.notEqual(floorScores[0], floorScores[1]);
  assert.equal(floorScores[2], 0);
  assert.equal(((floorScores[0]! + floorScores[1]!) / 2).toFixed(2), "58.22");
  assert.equal(graded.absoluteScore.toFixed(2), "38.81");
  const excluded = structuredClone(verified);
  for (const region of excluded.regions.filter(r => r.floorFeet === graded.floorResults![2].level)) region.role = "excluded";
  assert.equal(refinedCentralizedResult(ctx, excluded).absoluteScore.toFixed(2), "58.22");
  const empty = structuredClone(verified);
  for (const region of empty.regions) region.role = "occupied";
  assert.equal(refinedCentralizedResult(ctx, empty).absoluteScore, 0);
  assert.equal(graded.evidence?.layers.find(layer => layer.id === "ce-gathering")?.total, 2);
  assert.equal(graded.evidence?.layers.find(layer => layer.id === "ce-gathering")?.color, "#D6AD4F");
  assert(graded.floorResults!.slice(0, 2).every(floor => floor.centralized?.verified.length));
  assert.equal(graded.evidence?.measurements.floorsAwaitingReview, 0);
});

test("Centralized mixed scoring reduces only the floor-share term as occupied floor grows", () => {
  assert.equal(refinedGatheringScore(200, 200 / 400, 4, 1), 80);
  assert.equal(refinedGatheringScore(200, 200 / 800, 4, 1), 75);
  assert.equal(refinedGatheringScore(200, 200 / 1600, 4, 1), 72.5);
});
