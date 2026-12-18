
import { largestContinuousField } from "./continuousField";
import { containedCells, sampledCellVolume } from "./containedVolume";
import type { V4Context } from "./evaluateV4";
import { distance, horizontalDirections, type TriangleGrid, type Vec3 } from "./geometry";
import { coveredIntervalAir } from "./refinementAir";
import type { FloorSample } from "./surfaces";

export const MIN_VERIFIED_AREA = 16;
export const CLEAR_HEIGHT = 7;
export const DOUBLE_HEIGHT = 16;
export const OPEN_AREA_REFERENCE = 400;
export const DOUBLE_HEIGHT_VOLUME_REFERENCE = 6400;
export const clamp = (n: number) => Math.min(1, Math.max(0, n));
export const sampleArea = (samples: FloorSample[]) => samples.reduce((sum, sample) => sum + sample.area, 0);
export const share = (area: number, total: number) => total > 0 ? clamp(area / total) : null;
export const atHeight = (p: Vec3, h: number): Vec3 => [p[0], p[1], p[2] + h];
export const cell = (level: number, x: number, y: number) => level + ":" + x + ":" + y;
const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const directions = horizontalDirections(8);

type FloorStatus = "covered" | "roof" | "openVoid" | "unverifiedExterior" | "solidOrUnverifiedAir" | "obstructed" | "lowClearance" | "unverifiedLevel" | "unverifiedSurface";

export function qualifyRefinementFloor(ctx: V4Context) {
  const air = new Set(coveredIntervalAir(ctx.field, ctx.grid, ctx.mesh.bounds.planDiagonal, CLEAR_HEIGHT).map(s => s.id));
  const classes: Record<FloorStatus, FloorSample[]> = {
    covered: [], roof: [], openVoid: [], unverifiedExterior: [], solidOrUnverifiedAir: [],
    obstructed: [], lowClearance: [], unverifiedLevel: [], unverifiedSurface: [],
  };
  for (const sample of ctx.field.samples) {
    // Excluded Lobby elevations carry zero area after restriction. Retain their
    // locations and sampled support area for review, never for normalization.
    const status = sample.roofLid ? "roof"
      : sample.clearance !== null && sample.clearance < CLEAR_HEIGHT ? sample.floorClass === "obstructed" ? "obstructed" : "lowClearance"
      : sample.floorClass === "openVoid" ? "openVoid"
      : sample.floorClass === "exposed" ? "unverifiedExterior"
      : sample.floorClass === "obstructed" ? "obstructed"
      : sample.floorClass !== "sheltered" ? "unverifiedSurface"
      : !air.has(sample.id) ? "solidOrUnverifiedAir"
      : sample.levelId < 0 || sample.area <= 0 ? "unverifiedLevel"
      : "covered";
    classes[status].push(sample);
  }
  const covered = classes.covered;
  const area = sampleArea(covered);
  const byLevel = new Map<number, number>();
  for (const sample of covered) byLevel.set(sample.levelId, (byLevel.get(sample.levelId) ?? 0) + sample.area);
  const measurements = {
    verifiedFloorFt2: area,
    verifiedExteriorTerraceFt2: 0,
    possibleExteriorTerraceFt2: sampleArea(classes.unverifiedExterior),
    roofFt2: sampleArea(classes.roof),
    openVoidFt2: sampleArea(classes.openVoid),
    solidOrUnverifiedAirFt2: sampleArea(classes.solidOrUnverifiedAir),
    obstructedFt2: sampleArea(classes.obstructed),
    insufficientClearanceFt2: sampleArea(classes.lowClearance),
    unverifiedLevelFt2: classes.unverifiedLevel.reduce((sum, s) => sum + (s.area || ctx.field.sampleFeet ** 2), 0),
    unverifiedSurfaceFt2: sampleArea(classes.unverifiedSurface),
  };
  return { covered, area, byLevel, classes, measurements };
}

export type QualifiedFloor = ReturnType<typeof qualifyRefinementFloor>;

export function topology(samples: FloorSample[], grid?: TriangleGrid) {
  const byCell = new Map<string, FloorSample[]>();
  for (const s of samples) {
    const key = cell(s.levelId, s.ix, s.iy);
    const entries = byCell.get(key) ?? [];
    entries.push(s);
    byCell.set(key, entries);
  }
  const adjacent = (s: FloorSample) => neighbors.flatMap(([dx, dy]) => byCell.get(cell(s.levelId, s.ix + dx, s.iy + dy)) ?? [])
    .filter(n => Math.abs(n.position[2] - s.position[2]) <= 0.35 + 1e-6
      && (!grid || grid.segmentClear(atHeight(s.position, 3), atHeight(n.position, 3))));
  const seen = new Set<number>();
  const groups: FloorSample[][] = [];
  for (const s of samples) {
    if (seen.has(s.id)) continue;
    const queue = [s];
    seen.add(s.id);
    for (let i = 0; i < queue.length; i++) {
      for (const n of adjacent(queue[i])) {
        if (seen.has(n.id)) continue;
        seen.add(n.id);
        queue.push(n);
      }
    }
    groups.push(queue);
  }
  return { byCell, adjacent, groups };
}

export function qualifyingOpenVolume(ctx: V4Context, floor: QualifiedFloor) {
  const cells = containedCells(ctx.field, ctx.grid, ctx.mesh.bounds.planDiagonal, CLEAR_HEIGHT);
  const passing = floor.covered.filter(sample => cells.has(sample.id) && [1, 3.5, 6.99].every(height =>
    directions.every(dir => !ctx.grid.raycast(atHeight(sample.position, height), dir, 5, { skipTriangle: sample.triangleId }))));
  const field = largestContinuousField(passing, ctx.grid).field?.samples ?? [];
  const area = sampleArea(field);
  const allArea = sampleArea(passing);
  const actualVolume = sampledCellVolume(field, cells);
  return { cells, field, passing, area, allArea, actualVolume, share: share(area, floor.area), combinedShare: share(allArea, floor.area) };
}

export function qualifyingDoubleHeight(ctx: V4Context, floor: QualifiedFloor) {
  const allowed = new Set(floor.covered.map(s => s.id));
  const height = floor.covered.filter(s => (s.clearance ?? 0) >= DOUBLE_HEIGHT);
  const cells = containedCells(ctx.field, ctx.grid, ctx.mesh.bounds.planDiagonal, DOUBLE_HEIGHT);
  const air = ctx.field.samples.filter(s => cells.has(s.id) && allowed.has(s.id));
  const groups = topology(air, ctx.grid).groups.filter(group => sampleArea(group) >= MIN_VERIFIED_AREA)
    .sort((a, b) => sampleArea(b) - sampleArea(a));
  const samples = groups.flat();
  return { cells, groups, samples, area: sampleArea(samples), volume: sampledCellVolume(samples, cells),
    rejectedAir: sampleArea(height) - sampleArea(air), rejectedFragments: sampleArea(air) - sampleArea(samples) };
}

export { distance };
