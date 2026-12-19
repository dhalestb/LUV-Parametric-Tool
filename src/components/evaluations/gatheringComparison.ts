import type { DescriptorResult } from "./objDescriptorAnalysis";
import { gatheringAreaScore } from "./v4/gatheringMetrics";
import { PALETTE, patchLayer } from "./v4/evidence";
import type { Vec3 } from "./v4/geometry";

type Floor = NonNullable<DescriptorResult["floorResults"]>[number];
type Candidate = NonNullable<Floor["candidates"]>[number];

function floorLeaders(result: DescriptorResult | undefined) {
  if (result?.id !== "centralized" || result.version !== "centralized-area-v4.0.0") return null;
  const leaders = new Map<number, Candidate>();
  for (const floor of result.floorResults ?? []) {
    for (const candidate of floor.candidates ?? []) {
      if (!Number.isFinite(candidate.area) || candidate.area <= 0) continue;
      const current = leaders.get(floor.level);
      if (!current || candidate.area > current.area ||
          (candidate.area === current.area && candidate.region < current.region)) {
        leaders.set(floor.level, candidate);
      }
    }
  }
  return [...leaders].sort(([a], [b]) => a - b);
}

export function gatheringComparison(result: DescriptorResult | undefined, modelId: string) {
  const floors = floorLeaders(result);
  if (!floors?.length) return null;
  const [level, candidate] = floors.reduce((best, next) => next[1].area > best[1].area ? next : best);
  const patches: number[][] = [];
  const dimensions: { a: Vec3; b: Vec3; text: string }[] = [];
  for (const [, winner] of floors) {
    const patch = winner.patch;
    if (!patch?.length) continue;
    // Anchor inside a triangle so the label also sits on irregular or hollow footprints.
    let largest = 0;
    let anchor: Vec3 | undefined;
    for (let i = 0; i + 8 < patch.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = patch.slice(i, i + 9);
      const area = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
      if (area <= largest) continue;
      largest = area;
      anchor = [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3];
    }
    if (!anchor) continue;
    patches.push(patch);
    dimensions.push({ a: anchor, b: anchor, text: `${winner.area.toFixed(2)} ft²` });
  }
  const layers = patches.length ? [{
    ...patchLayer({
      id: `ce-floor-gathering/${modelId}`,
      label: "Candidate focal space per floor",
      color: PALETTE.gold, status: "measured", components: ["Gathering area"],
    }, patches, patches.length),
    dimensions,
  }] : [];
  return { candidate, level, areaScore: gatheringAreaScore(candidate.area), layers };
}

/** Display-only cohort. Only models awaiting a building score participate in the provisional area rank. */
export function gatheringScoreRanks(entries: { id: string; result?: DescriptorResult }[]) {
  const ranks = new Map<string, { absoluteScore: number; comparativeRank: number; cohortSize: number }>();
  const current = entries.filter(entry => entry.result?.version === "centralized-area-v4.0.0");

  const scores = current.flatMap(({ id, result }) => {
    if (Number.isFinite(result?.absoluteScore)) return [];
    const floors = floorLeaders(result);
    return floors?.length ? [{ id, value: gatheringAreaScore(Math.max(...floors.map(([, c]) => c.area))) }] : [];
  });
  for (const { id, value } of scores) {
    ranks.set(id, { absoluteScore: value, comparativeRank: 1 + scores.filter(s => s.value < value).length, cohortSize: scores.length });
  }
  return ranks;
}
