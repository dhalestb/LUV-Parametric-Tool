
import { evaluationLocalStorage } from "../evaluationStorage";
import type { ImportedObj, UnitName, UpAxis } from "../../lattice/types";
import type { DescriptorResult } from "../objDescriptorAnalysis";
import type { V4Context } from "./evaluateV4";
import { PALETTE, patchLayer, squarePatch } from "./evidence";
import type { Vec3 } from "./geometry";
import { atHeight, cell, distance, MIN_VERIFIED_AREA, sampleArea, topology } from "./refinementFloor";
import { REFINED_REVIEW_METHOD, REFINED_REVIEW_GEOMETRY_VERSION, REFINEMENT_EVIDENCE_VERSION, REFINEMENT_VERSIONS } from "../descriptorVersion";
import type { RefinementContext } from "./refinedEvaluations";
import { architecturalFloor, evaluateFloors, restoreReview, VERIFICATION_VERSION, type ConnectionReview, type RegionReview, type SpatialVerification } from "./spatialVerification";
import type { FloorSample } from "./surfaces";
import { approachLayer, directedApproaches, geometryHash, verifiedResult } from "./verifiedCentralizedResult";

export function refinedReviewKey(filename: string, hash: string) {
  return "luv-spatial-review:" + REFINED_REVIEW_METHOD + ":" + filename + ":" + hash;
}

export function createRefinedReview(data: RefinementContext, source: Pick<SpatialVerification, "geometryHash" | "sourceId" | "filename" | "unit" | "up">): SpatialVerification {
  const { ctx, floor, gathering, approaches, reconstruction } = data;
  const regions: RegionReview[] = [];
  const regionBySample = new Map<number, number>();
  const samplesByRegion = new Map<number, FloorSample[]>();
  const idByFocal = new Map<number, number>();
  const levelElevation = new Map(ctx.field.levels.map(level => [level.id, level.elevation]));
  function addRegion(samples: FloorSample[], eligible: boolean, note: string) {
    const id = regions.length + 1;
    const area = sampleArea(samples);
    const z = samples.reduce((sum, s) => sum + s.area * s.position[2], 0) / area;
    regions.push({ id, sampleIds: samples.map(s => s.id), boundaryCells: samples.map(s => s.position), levelFeet: z,
      floorFeet: levelElevation.get(samples[0].levelId) ?? z, area, usableTotal: area, focalEligible: eligible,
      usablePatch: samples.flatMap(s => squarePatch(s.position, ctx.field.sampleFeet)),
      clearHeight: samples.reduce((min, s) => Math.min(min, s.clearance ?? 0), Infinity), openSky: false,
      width: null, role: eligible ? "candidate" : "unknown", note });
    samplesByRegion.set(id, samples);
    for (const sample of samples) regionBySample.set(sample.id, id);
    return id;
  }
  for (const proposal of gathering.candidates) {
    idByFocal.set(proposal.id, addRegion(proposal.samples, true, "Focal-space proposal from " + proposal.reason + ". Confirm gathering use and independent approaches."));
  }
  const remainder = new Map<string, FloorSample[]>();
  for (const s of floor.covered) {
    if (regionBySample.has(s.id)) continue;
    const key = s.levelId + ":" + (gathering.regionOf.get(s.id) ?? "unassigned");
    const group = remainder.get(key) ?? [];
    group.push(s);
    remainder.set(key, group);
  }
  for (const group of remainder.values()) {
    for (const connected of topology(group, ctx.grid).groups) {
      const sourceRegion = gathering.regionOf.get(connected[0].id);
      const bounded = sourceRegion !== undefined && reconstruction.movementConnections.some(edge =>
        edge.type === "opening" && edge.status === "verified" && (edge.from === sourceRegion || edge.to === sourceRegion));
      const area = sampleArea(connected);
      const floorArea = floor.byLevel.get(connected[0].levelId) ?? 0;
      // A distinct room may be inspected manually even where the automated
      // core screen did not propose a gathering footprint.
      const eligible = bounded && area >= 100 && area <= .85 * floorArea && connected.every(s =>
        !gathering.candidates.some(c => c.region === gathering.regionOf.get(s.id)));
      addRegion(connected, false, eligible ? "Source-bounded room. Confirm use and approaches if this is a gathering destination."
        : "Verified floor outside proposed focal footprints. Review its architectural use.");
      regions[regions.length - 1].focalEligible = eligible;
    }
  }

  const connections: ConnectionReview[] = [];
  const pairs = new Set<string>();
  function addConnection(from: number | undefined, to: number | undefined, path: Vec3[], type: ConnectionReview["type"], note: string) {
    if (from === undefined || to === undefined || from === to) return;
    const key = Math.min(from, to) + ":" + Math.max(from, to);
    if (pairs.has(key)) return;
    pairs.add(key);
    connections.push({ from, to, path, type, note, state: "unknown" });
  }
  const sampleByPosition = new Map(floor.covered.map(s => [s.position.join(","), s.id]));
  for (const approach of approaches) {
    const from = idByFocal.get(approach.id);
    for (const path of approach.branches) {
      addConnection(from, regionBySample.get(sampleByPosition.get(path[path.length - 1].join(",")) ?? -1),
        path, "passage", "Source-checked local walking strip. Confirm its architectural use before scoring.");
    }
  }
  const plan = topology(floor.covered, ctx.grid);
  for (const [from, samples] of samplesByRegion) {
    for (const sample of samples) {
      for (const next of plan.adjacent(sample)) {
        const to = regionBySample.get(next.id);
        if (to === undefined || from >= to) continue;
        addConnection(from, to, [sample.position, next.position], "passage", "Adjacent measured floor cells. Architectural passage still requires review.");
      }
    }
  }
  return { ...source, version: VERIFICATION_VERSION, method: REFINED_REVIEW_METHOD, regions, connections,
    coverageConfirmed: false, updatedAt: new Date().toISOString() };
}

/** Restore user annotations against this source and method. Saved geometry is never used as evidence. */
export async function loadRefinedReview(data: RefinementContext, mesh: ImportedObj, up: UpAxis, unit: UnitName, slotId?: string) {
  const hash = await geometryHash(mesh, up, unit);
  const previousHash = hash + ":" + (slotId ?? "unassigned") + ":" + REFINED_REVIEW_GEOMETRY_VERSION;
  const geometryHashWithMethod = slotId?.startsWith("L") ? previousHash + ":all-floors" : previousHash;
  const reference = createRefinedReview(data, { geometryHash: geometryHashWithMethod, sourceId: mesh.id, filename: mesh.filename, unit, up });
  const saved = evaluationLocalStorage.getItem(refinedReviewKey(mesh.filename, geometryHashWithMethod));
  const previous = !saved && geometryHashWithMethod !== previousHash ? evaluationLocalStorage.getItem(refinedReviewKey(mesh.filename, previousHash)) : null;
  if (!saved && !previous) return reference;
  const restored = restoreReview(JSON.parse((saved ?? previous)!), reference);
  validateRefinedRoutes(restored, data.ctx);
  return { ...restored, sourceId: mesh.id };
}

export function validateRefinedRoutes(review: SpatialVerification, ctx: V4Context) {
  const byCell = new Map<string, Vec3[]>();
  const step = ctx.field.sampleFeet;
  for (const region of review.regions) {
    if (region.role === "excluded") continue;
    for (const p of region.boundaryCells) {
      const key = cell(0, Math.floor(p[0] / step), Math.floor(p[1] / step));
      const samples = byCell.get(key) ?? [];
      samples.push(p);
      byCell.set(key, samples);
    }
  }
  function supported(p: Vec3) {
    const x = Math.floor(p[0] / step), y = Math.floor(p[1] / step);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if ((byCell.get(cell(0, x + dx, y + dy)) ?? []).some(q =>
          Math.abs(q[2] - p[2]) <= .35 && Math.hypot(q[0] - p[0], q[1] - p[1]) <= step)) return true;
      }
    }
    return false;
  }
  for (const route of review.connections) {
    if (route.state !== "connected") continue;
    const from = review.regions.find(r => r.id === route.from);
    const to = review.regions.find(r => r.id === route.to);
    if (!from || !to || from.role === "excluded" || to.role === "excluded") continue;
    if (architecturalFloor(from) !== architecturalFloor(to)) throw new Error("Refined approaches must stay on the same verified floor.");
    for (let i = 1; i < route.path.length; i++) {
      const a = route.path[i - 1], b = route.path[i];
      const count = Math.max(1, Math.ceil(distance(a, b) / Math.min(.5, step)));
      const clear = [1.5, 3, 5.5].every(h => ctx.grid.segmentClear(atHeight(a, h), atHeight(b, h)));
      if (!clear) throw new Error("The approach intersects source geometry.");
      for (let n = 0; n <= count; n++) {
        const t = n / count;
        if (!supported([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])) {
          throw new Error("The approach leaves the verified occupiable floor.");
        }
      }
    }
  }
}

export function refinedCentralizedResult(data: RefinementContext, review: SpatialVerification): DescriptorResult {
  validateRefinedRoutes(review, data.ctx);
  const floors = evaluateFloors(review);
  const result = verifiedResult(review, data.ctx, floors);
  const regions = new Map(review.regions.map(region => [region.id, region]));
  const elevations = new Map(data.ctx.field.levels.map(level => [level.id, level.elevation]));
  const coveredFields = new Map<number, number>();
  const excludedSamples = new Set(review.regions.filter(region => region.role === "excluded").flatMap(region => region.sampleIds));
  const occupiedSupport = data.floor.covered.filter(sample => !excludedSamples.has(sample.id));
  for (const group of topology(occupiedSupport, data.ctx.grid).groups) {
    const elevation = elevations.get(group[0].levelId);
    if (elevation !== undefined) coveredFields.set(elevation, Math.max(coveredFields.get(elevation) ?? 0, sampleArea(group)));
  }
  const floorResults = (result.floorResults ?? []).map((floor, index) => {
    const verifiedFloor = floors[index];
    // The reviewed winner always takes precedence. Pending choices are local
    // to the floor and prefer authored approaches before geometric area.
    const proposed = verifiedFloor.complete ? undefined : verifiedFloor.destinations
      .filter(destination => destination.region.focalEligible)
      .sort((a, b) => b.approaches - a.approaches || b.region.area - a.region.area || a.region.id - b.region.id)[0]?.region;
    const target = verifiedFloor.complete ? verifiedFloor.primary?.region : proposed;
    const primaryProposal = proposed?.id;
    const verified = target ? directedApproaches(verifiedFloor.connections, target, regions, "connected") : [];
    const potential = proposed ? directedApproaches(verifiedFloor.connections, proposed, regions, "unknown") : [];
    const verifiedFloorFt2 = review.regions.filter(region => architecturalFloor(region) === floor.level)
      .reduce((sum, region) => sum + (region.usableTotal ?? region.area), 0);
    const largestCoveredFieldFt2 = coveredFields.get(floor.level) ?? 0;
    const hasVerifiedFloor = largestCoveredFieldFt2 >= MIN_VERIFIED_AREA;
    const missing = hasVerifiedFloor ? "No qualifying proposal · floor review pending" : "No qualifying proposal · fragmented cover awaits floor review";
    const score = verifiedFloor.complete && hasVerifiedFloor ? floor.score ?? 0 : null;
    return { ...floor, score,
      status: verifiedFloor.complete ? (hasVerifiedFloor ? floor.status : "Reviewed · excluded from floor mean") : proposed ? "Focal proposal awaiting review" : missing,
      centralized: { verifiedFloorFt2, largestCoveredFieldFt2, verifiedFloor: hasVerifiedFloor,
        reviewComplete: verifiedFloor.complete, primaryProposal, verified, potential } };
  });
  const scoreComponents = result.components.map(component => component.name);
  const footprints = (proposed: boolean) => floorResults.flatMap(floor => {
    const id = proposed ? floor.centralized.primaryProposal : floor.primary;
    const candidate = floor.candidates?.find(candidate => candidate.region === id);
    return candidate?.patch ? [candidate.patch] : [];
  });
  const layers = [
    patchLayer({ id: "ce-gathering", color: PALETTE.gold, status: "measured",
      label: "Confirmed primary gathering destinations", components: scoreComponents }, footprints(false)),
    patchLayer({ id: "ref-ce-proposals", color: PALETTE.cyan, status: "potential", opacity: .2,
      label: "Proposed primary focal footprints · unscored", components: [] }, footprints(true)),
    approachLayer(floorResults.flatMap(floor => floor.centralized.verified), false, scoreComponents),
    approachLayer(floorResults.flatMap(floor => floor.centralized.potential), true, []),
  ].filter(layer => layer.total > 0);
  const evidence = result.evidence ?? {
    descriptorId: "centralized", version: REFINEMENT_VERSIONS.centralized, sourceId: data.ctx.mesh.sourceId,
    sourceHash: data.ctx.mesh.sourceHash, coordinateSystem: "spec-feet-z-up" as const, units: "ft" as const,
    validity: "insufficient-evidence" as const, components: [], layers: [], measurements: {}, notes: [],
  };
  const included = floorResults.filter(floor => floor.centralized.verifiedFloor);
  const available = included.length > 0 && floorResults.every(floor => floor.centralized.reviewComplete);
  const absoluteScore = available ? included.reduce((sum, floor) => sum + floor.score!, 0) / included.length : NaN;
  const version = REFINEMENT_VERSIONS.centralized;
  // The prior component means use successful destinations only. Include the
  // zero contributions from the other reviewed occupiable floors as well.
  const factor = available ? included.filter(floor => floor.primary !== undefined).length / included.length : 1;
  const components = result.components.map(c => ({ ...c, value: c.value * factor,
    contribution: c.contribution === undefined ? undefined : c.contribution * factor,
    raw: c.raw === undefined ? undefined : c.raw * factor }));
  return { ...result, version, components, floorResults, available, absoluteScore, score: available ? Math.round(absoluteScore) : 0,
    unavailableReason: available ? undefined : included.length ? "Complete every outstanding floor review or classification." : "No verified occupiable floor for the building mean.",
    evidence: { ...evidence, version, validity: available ? "architectural-proxy" : evidence.validity,
      components: evidence.components.map(c => ({ ...c, raw: c.raw === null ? null : c.raw * factor, precise: c.precise === null ? null : c.precise * factor })), reviewLayers: data.reviewLayers, layers,
      measurements: { ...data.floor.measurements, ...evidence.measurements, evidenceRevision: REFINEMENT_EVIDENCE_VERSION,
        aggregationVersion: version, gatheringRationale: "Equal mean across reviewed verified occupiable floors, including zero when no primary qualifies.",
        reviewedFloorsWithoutDestination: included.filter(floor => floor.centralized.reviewComplete && floor.primary === undefined).length,
        verifiedOccupiableFloors: floorResults.filter(floor => floor.centralized.verifiedFloor).length,
        floorsInvestigated: floorResults.length,
        proposedGatheringFootprints: footprints(true).length,
        confirmedGatheringFootprints: footprints(false).length,
        floorsWithoutQualifyingDestinations: floorResults.filter(floor => floor.primary === undefined && floor.centralized.primaryProposal === undefined).length,
        floorsAwaitingReview: floorResults.filter(floor => !floor.centralized.reviewComplete).length,
        undifferentiatedGatheringCoresRejected: data.gathering.unbounded.length },
      notes: [...evidence.notes, "Each verified floor is investigated independently. Pending proposals remain unscored."] } };
}
