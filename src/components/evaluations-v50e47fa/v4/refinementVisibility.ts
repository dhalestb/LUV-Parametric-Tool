
import type { RegionReconstruction } from "./architecturalRegions";
import type { NetworkNode } from "./circulation";
import type { V4Context } from "./evaluateV4";
import type { Segment } from "./evidence";
import type { Vec3 } from "./geometry";
import { atHeight, clamp, distance, MIN_VERIFIED_AREA, sampleArea, share } from "./refinementFloor";
import type { FocalCandidate } from "./refinementGathering";
import type { FloorSample } from "./surfaces";

export function refinementVisibility(ctx: V4Context, floor: FloorSample[], reconstruction: RegionReconstruction,
  gathering: { regionOf: Map<number, number>; candidates: FocalCandidate[] }) {
  const floorIds = new Set(floor.map(s => s.id));
  const views = ctx.sameLevel.origins.filter(n => floorIds.has(n.sampleId));
  const key = (p: Vec3) => p.map(x => x.toFixed(6)).join(",");
  const eyePoint = (p: Vec3) => atHeight(p, ctx.eyeHeight);
  const lookup = new Map(views.map(n => [key(eyePoint(n.position)), n]));
  const regionOf = (n: NetworkNode) => gathering.regionOf.get(n.sampleId);
  const groupAreas = new Map(reconstruction.regions.map(r => [r.id,
    sampleArea(r.sampleIds.filter(id => floorIds.has(id)).map(id => ctx.field.samples[id]))]));
  const pairs = new Set<string>();
  const connectedPairs = new Set<string>();
  const connectedRegions = new Set<number>();
  const connections = new Map<number, Set<number>>();
  let tested = 0, clear = 0, length = 0;
  const visibleSamples = new Set<number>();
  for (const ray of ctx.sameLevel.rays) {
    const a = lookup.get(key(ray.a)), b = lookup.get(key(ray.b));
    if (!a || !b || a.levelId !== b.levelId) continue;
    tested++;
    const ra = regionOf(a), rb = regionOf(b);
    if (ra !== undefined && rb !== undefined && ra !== rb
      && (groupAreas.get(ra) ?? 0) >= MIN_VERIFIED_AREA && (groupAreas.get(rb) ?? 0) >= MIN_VERIFIED_AREA) {
      const pair = [ra, rb].sort((i, j) => i - j).join(":");
      pairs.add(pair);
      if (ray.clear) {
        connectedPairs.add(pair);
        connectedRegions.add(ra);
        connectedRegions.add(rb);
      }
    }
    if (!ray.clear) continue;
    clear++;
    length += distance(ray.a, ray.b);
    for (const [from, to] of [[a, b], [b, a]]) {
      const targets = connections.get(from.id) ?? new Set<number>();
      targets.add(to.id);
      connections.set(from.id, targets);
    }
    visibleSamples.add(a.sampleId);
    visibleSamples.add(b.sampleId);
  }
  const groups = new Map<number, NetworkNode[]>();
  for (const node of views) {
    const region = regionOf(node);
    if (region === undefined || (groupAreas.get(region) ?? 0) < MIN_VERIFIED_AREA || !connections.get(node.id)?.size) continue;
    const nodes = groups.get(region) ?? [];
    nodes.push(node);
    groups.set(region, nodes);
  }

  const strongest = new Map<number, { region: number; nodes: NetworkNode[] }>();
  for (const [region, nodes] of groups) {
    const level = nodes[0].levelId;
    const old = strongest.get(level);
    if (!old || nodes.length > old.nodes.length || (nodes.length === old.nodes.length && region < old.region)) {
      strongest.set(level, { region, nodes });
    }
  }
  const targets = new Set<number>();
  const display = [...strongest].map(([level, { region, nodes }]) => {
    const best = [...nodes].sort((a, b) => (connections.get(b.id)?.size ?? 0) - (connections.get(a.id)?.size ?? 0) || a.id - b.id)[0];
    const group = floor.filter(s => s.levelId === level && gathering.regionOf.get(s.id) === region);
    const meets = (edge: { from: number; to: number; status: string }) => (edge.from === region || edge.to === region) && edge.status === "verified";
    const bounded = reconstruction.movementConnections.some(c => meets(c) && c.type === "opening")
      || reconstruction.organizationalRelationships.some(c => meets(c) && c.type === "shared-wall");
    const visible = (p: Vec3) => distance(best.position, p) < 1e-6 || ctx.grid.segmentClear(eyePoint(best.position), eyePoint(p));
    const blue = bounded ? group : group.filter(s => distance(s.position, best.position) <= 10 && visible(s.position));
    const arrows: Segment[] = gathering.candidates.filter(c => c.level === level && distance(c.center, best.position) >= 0.5 && visible(c.center))
      .slice(0, 2).map(c => {
        targets.add(c.id);
        return { a: eyePoint(best.position), b: eyePoint(c.center) };
      });
    return { level, bounded, blue, point: eyePoint(best.position), arrows };
  });
  const mean = clear ? length / clear : null;
  return {
    tested, clear, mean, coverage: share(clear, tested),
    lengthRatio: mean === null ? 0 : clamp(mean / Math.max(1, ctx.mesh.bounds.planDiagonal)),
    pairs: pairs.size, connectedPairs: connectedPairs.size, pairShare: share(connectedPairs.size, pairs.size) ?? 0,
    origins: views.length, connectedOrigins: visibleSamples.size, gatheringTargets: targets.size,
    connectedRegionArea: [...connectedRegions].reduce((sum, id) => sum + (groupAreas.get(id) ?? 0), 0), display,
  };
}
