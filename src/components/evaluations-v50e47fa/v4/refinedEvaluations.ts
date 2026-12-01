
import type { DescriptorResult, DescriptorSource } from "../objDescriptorAnalysis";
import { CONTAINED_GEOMETRY_REVISION, REFINEMENT_EVIDENCE_VERSION, REFINEMENT_VERSIONS } from "../descriptorVersion";
import { reconstructArchitecturalRegions } from "./architecturalRegions";
import { buildV4Context, type V4Context } from "./evaluateV4";
import { arrowLayer, nonEmptyLayers, PALETTE, patchLayer, pointLayer, polylineLayer, squarePatch,
  type ComponentEvidence, type EvidenceLayer } from "./evidence";
import { containedVolumeLayer, sampledCellVolume } from "./containedVolume";
import { clamp, DOUBLE_HEIGHT_VOLUME_REFERENCE, MIN_VERIFIED_AREA, OPEN_AREA_REFERENCE, qualifyingDoubleHeight,
  qualifyRefinementFloor, qualifyingOpenVolume, sampleArea, share, type QualifiedFloor } from "./refinementFloor";
import { auditedApproaches, focalCandidates, verifiedCirculationCoverage, verifiedWalkingPlan } from "./refinementGathering";
import { refinementVisibility } from "./refinementVisibility";
import type { FloorSample } from "./surfaces";

export function buildRefinementContext(source: DescriptorSource, id: string, slotId?: string) {
  const ctx = buildV4Context(source, id, { lobbySlotId: slotId });
  const floor = qualifyRefinementFloor(ctx);
  const reconstruction = reconstructArchitecturalRegions(ctx, { enabled: true });
  if (!reconstruction) throw new Error("Unable to reconstruct measured architectural regions.");
  const gathering = focalCandidates(ctx, floor.covered, reconstruction);
  const walking = verifiedWalkingPlan(ctx, floor.covered);
  const approaches = auditedApproaches(walking, gathering.candidates);
  const circulationCoverage = verifiedCirculationCoverage(walking, floor.covered, gathering.regionOf, reconstruction);
  const reviewLayers = floorReviewLayers(floor, ctx.field.sampleFeet);
  return { ctx, floor, reconstruction, gathering, approaches, circulationCoverage, reviewLayers };
}

function floorReviewLayers(floor: QualifiedFloor, step: number) {
  const classes = [
    ["covered", "Verified covered floor", PALETTE.cyan, "verified"],
    ["roof", "Excluded roof lids", PALETTE.gray, "excluded"],
    ["openVoid", "Open-sky void base", PALETTE.deepBlue, "excluded"],
    ["unverifiedExterior", "Possible exterior terrace · review", PALETTE.gold, "potential"],
    ["solidOrUnverifiedAir", "Solid geometry or unverified air · review", PALETTE.gold, "potential"],
    ["obstructed", "Obstructed support", PALETTE.gray, "excluded"],
    ["lowClearance", "Insufficient clear height", PALETTE.midBlue, "excluded"],
    ["unverifiedLevel", "Unverified or excluded floor level · review", PALETTE.gold, "potential"],
    ["unverifiedSurface", "Unverified floor class · review", PALETTE.gold, "potential"],
  ] as const;
  return nonEmptyLayers(classes.map(([key, label, color, status]) =>
    patchLayer({ id: "review-floor-" + key, label, color, status, components: [] },
      floor.classes[key].map(s => squarePatch(s.position, step)))));
}

export type RefinementContext = ReturnType<typeof buildRefinementContext>;
type ScoreId = keyof typeof REFINEMENT_VERSIONS;

function metric(name: string, formula: string, raw: number | null, ratio: number | null, weight: number, units: string, layerIds: string[]): ComponentEvidence {
  return { name, formula, intent: name, normalization: "Clamped fraction × 100", units, raw, weight,
    precise: ratio === null ? null : 100 * ratio, status: ratio === null ? "unavailable" : "measured", layerIds };
}

function result(ctx: V4Context, floor: QualifiedFloor, id: ScoreId, name: string, baseline: DescriptorResult | undefined,
  components: ComponentEvidence[], layers: EvidenceLayer[], measurements: Record<string, number | string | null>,
  notes: string[], heldReason?: string): DescriptorResult {
  const unavailableReason = heldReason ?? (floor.area < MIN_VERIFIED_AREA
    ? "Held for floor review. Less than 16 ft² of occupiable covered floor is verified." : undefined);
  const absoluteScore = unavailableReason ? NaN : components.reduce((sum, c) => sum + (c.precise ?? 0) * c.weight, 0);
  const version = REFINEMENT_VERSIONS[id];
  return { id, name, version, available: Number.isFinite(absoluteScore), absoluteScore,
    unavailableReason, score: Number.isFinite(absoluteScore) ? Math.round(absoluteScore) : 0,
    components: components.map(c => ({ ...c, value: Math.round(c.precise ?? 0), precise: c.precise ?? undefined,
      raw: c.raw ?? undefined, rawUnit: c.units, contribution: (c.precise ?? 0) * c.weight })),
    evidence: { descriptorId: id, version, sourceId: ctx.mesh.sourceId, sourceHash: ctx.mesh.sourceHash,
      coordinateSystem: "spec-feet-z-up", units: "ft",
      validity: unavailableReason ? "insufficient-evidence" : id === "openVolume" || id === "verticallyIntegrated" ? "verified-geometric" : "architectural-proxy",
      components, layers: nonEmptyLayers(layers), measurements: { evidenceRevision: REFINEMENT_EVIDENCE_VERSION,
        ...((id === "openVolume" || id === "verticallyIntegrated") ? { geometryRevision: CONTAINED_GEOMETRY_REVISION } : {}),
        publishedScore: baseline && Number.isFinite(baseline.absoluteScore) ? baseline.absoluteScore : null, ...floor.measurements, ...measurements },
      notes: [...notes, "The shared denominator counts sampled covered floor with at least 7 ft of supported air. Roofs and unverified exterior terraces are excluded."] } };
}

export function refinementResults(data: RefinementContext, baseline: DescriptorResult[]): DescriptorResult[] {
  const { ctx, floor, reconstruction, gathering, approaches, circulationCoverage } = data;
  const published = (id: ScoreId) => baseline.find(d => d.id === id);
  const patches = (samples: FloorSample[]) => samples.map(s => squarePatch(s.position, ctx.field.sampleFeet));
  const open = qualifyingOpenVolume(ctx, floor);
  const largestIds = new Set(open.field.map(s => s.id));
  const openResult = result(ctx, floor, "openVolume", "Open Volume", published("openVolume"), [
    metric("Largest sheltered field capacity", "clamp(A / 400 ft²)", open.area, clamp(open.area / OPEN_AREA_REFERENCE), .5, "ft²", ["ref-ov-primary"]),
    metric("Largest sheltered field share", "clamp(A / F)", open.area, open.share, .5, "ft²", ["ref-ov-primary"]),
  ], [
    patchLayer({ id: "ref-ov-primary", color: PALETTE.cyan, label: "Largest qualifying field · scored", status: "measured",
      components: ["Largest sheltered field capacity", "Largest sheltered field share"] }, patches(open.field)),
    containedVolumeLayer({ id: "ref-ov-volume", color: PALETTE.cyan, opacity: .22, label: "Largest field · 7 ft scoring volume", status: "verified",
      components: ["Largest sheltered field capacity", "Largest sheltered field share"] }, open.field, open.cells, 7),
    patchLayer({ id: "ref-ov-other", color: PALETTE.gold, label: "Other qualifying fields · area reported", status: "reference", components: [] },
      patches(open.passing.filter(s => !largestIds.has(s.id)))),
  ], { largestQualifyingFt2: open.area, combinedQualifyingFt2: open.allArea, largestQualifyingPercent: open.share === null ? null : 100 * open.share,
    combinedQualifyingPercent: open.combinedShare === null ? null : 100 * open.combinedShare,
    largestFixedHeightFt3: 7 * open.area, combinedFixedHeightFt3: 7 * open.allArea, largestSampledClearFt3: open.actualVolume },
  ["Score uses the largest continuous field. Combined qualifying fields and sampled clear volume are diagnostic. Clearance is sampled at eight radial directions at three heights."]);

  const visual = refinementVisibility(ctx, floor.covered, reconstruction, gathering);
  const visualResult = result(ctx, floor, "visuallyConnected", "Visually Connected", published("visuallyConnected"), [
    metric("Same-floor sightline coverage", "unobstructed sightlines / tested sightlines", visual.clear, visual.coverage, .4, "rays", ["ref-vc-blue"]),
    metric("Clear sightline length", "clamp(mean clear length / plan diagonal)", visual.mean, visual.lengthRatio, .3, "ft", ["ref-vc-arrows"]),
    metric("Distinct spaces connected", "connected source-separated pairs / tested pairs", visual.connectedPairs, visual.pairShare, .3, "pairs", ["ref-vc-blue"]),
  ], [
    patchLayer({ id: "ref-vc-blue", color: PALETTE.cyan, label: "Strongest viewing regions", status: "verified",
      components: ["Same-floor sightline coverage", "Distinct spaces connected"] }, patches(visual.display.flatMap(d => d.blue))),
    pointLayer({ id: "ref-vc-point", color: PALETTE.gold, label: "Strongest sampled eye positions", status: "verified", components: [] }, visual.display.map(d => d.point)),
    arrowLayer({ id: "ref-vc-arrows", color: PALETTE.gold, label: "Unobstructed rays to same-floor gathering candidates", status: "verified",
      components: ["Clear sightline length"] }, visual.display.flatMap(d => d.arrows)),
  ], { raysTested: visual.tested, raysClear: visual.clear, clearRayPercent: visual.coverage === null ? null : 100 * visual.coverage,
    distinctPairsTested: visual.pairs, distinctPairsConnected: visual.connectedPairs, meanSightlineFeet: visual.mean,
    visibleGatheringLocations: visual.gatheringTargets, coveredViewingOrigins: visual.connectedOrigins, sampledViewingOrigins: visual.origins,
    visuallyConnectedRegionFt2: visual.connectedRegionArea, visuallyConnectedRegionPercent: floor.area ? 100 * visual.connectedRegionArea / floor.area : null,
    viewingOriginCoveragePercent: visual.origins ? 100 * visual.connectedOrigins / visual.origins : null,
    blueRegionFt2: sampleArea(visual.display.flatMap(d => d.blue)), boundedViewingRegions: visual.display.filter(d => d.bounded).length },
  ["Experimental score. The corrected blue/gold display uses source-bounded rooms or a visible 10 ft catchment from the strongest eye point. Gold arrows illustrate directly tested lines; gathering uses remain proposals."],
  visual.coverage === null && floor.area >= MIN_VERIFIED_AREA ? "No covered same-floor sightline sample pairs." : undefined);

  const routed = gathering.candidates.filter((_, i) => approaches[i].status !== "unverified");
  const integrated = gathering.candidates.filter((_, i) => approaches[i].status === "integrated");
  const pending = gathering.candidates.filter((_, i) => approaches[i].status === "unverified");
  const reachedArea = routed.reduce((sum, c) => sum + c.area, 0);
  const integratedArea = integrated.reduce((sum, c) => sum + c.area, 0);
  const connectedArea = sampleArea(circulationCoverage.connected);
  const linkedArea = sampleArea(circulationCoverage.linked);
  const potential = reconstruction.movementConnections.filter(c => c.status !== "verified")
    .map(c => (c.chainNodeIds.length ? c.chainNodeIds : c.sampleNodePairs[0] ?? []).map(id => ctx.network.nodes[id].position))
    .filter(path => path.length >= 2);
  const circulationResult = result(ctx, floor, "circulationActivated", "Circulation Activated", published("circulationActivated"), [
    metric("Verified local network coverage", "clamp(connected floor area / F)", connectedArea, share(connectedArea, floor.area), .4, "ft²", ["ref-ca-coverage"]),
    metric("Verified area connected across spaces", "clamp(area served across source-checked openings / F)", linkedArea, share(linkedArea, floor.area), .3, "ft²", ["ref-ca-interface"]),
    metric("Gathering area with a verified approach", "clamp(reached gathering area / F)", reachedArea, share(reachedArea, floor.area), .2, "ft²", ["ref-ca-reached", "ref-ca-route"]),
    metric("Gathering area with integrated local access", "clamp(integrated gathering area / F)", integratedArea, share(integratedArea, floor.area), .1, "ft²", ["ref-ca-route"]),
  ], [
    patchLayer({ id: "ref-ca-coverage", color: PALETTE.cyan, opacity: .16, label: "Verified same-floor movement support", status: "verified",
      components: ["Verified local network coverage"] }, patches(circulationCoverage.connected)),
    patchLayer({ id: "ref-ca-interface", color: PALETTE.midBlue, opacity: .26, label: "Measured area linked by a verified opening", status: "verified",
      components: ["Verified area connected across spaces"] }, patches(circulationCoverage.linked)),
    patchLayer({ id: "ref-ca-reached", color: PALETTE.gold, label: "Gathering with source-checked local access", status: "verified",
      components: ["Gathering area with a verified approach"] }, patches(routed.flatMap(c => c.samples))),
    polylineLayer({ id: "ref-ca-route", color: PALETTE.cyan, label: "Verified local approaches", status: "verified",
      components: ["Gathering area with a verified approach", "Gathering area with integrated local access"] }, approaches.filter(a => a.path.length >= 2).map(a => a.path)),
    polylineLayer({ id: "ref-ca-potential", color: PALETTE.cyan, label: "Potential routes · unscored", status: "potential", lineStyle: "dashed", components: [] }, potential),
    patchLayer({ id: "ref-ca-pending", color: PALETTE.gold, label: "Unverified gathering candidates · unscored", status: "potential", components: [] }, patches(pending.flatMap(c => c.samples))),
  ], { connectedFloorFt2: connectedArea, linkedRegionFloorFt2: linkedArea, verifiedInterfaces: circulationCoverage.verifiedInterfaces,
    connectedFloorPercent: floor.area ? 100 * connectedArea / floor.area : null, linkedRegionFloorPercent: floor.area ? 100 * linkedArea / floor.area : null,
    distinctGatheringFootprints: gathering.candidates.length, reachedGatheringFootprints: routed.length, integratedGatheringFootprints: integrated.length,
    reachedGatheringFt2: reachedArea, integratedGatheringFt2: integratedArea, reachedFloorPercent: 100 * reachedArea / Math.max(1, floor.area),
    integratedFloorPercent: 100 * integratedArea / Math.max(1, floor.area), unverifiedGatheringFootprints: pending.length,
    localWalkSearchCapped: approaches.filter(a => a.incomplete).length },
  ["A route needs a supported two-foot strip, 7 ft overhead and clear geometry at three walking heights. Coverage uses the largest verified connected component per floor. Between-space credit also requires a physically crossed source-checked opening.",
    "Integrated gathering access needs two contacts at least 3 ft apart linked outside the gathering footprint. Same-floor network evidence does not verify building-wide, exterior, or cross-level circulation."]);

  const vertical = qualifyingDoubleHeight(ctx, floor);
  const volumeLayer = containedVolumeLayer({ id: "ref-vi-air", color: PALETTE.cyan, opacity: .25,
    label: "Covered Double-Height Space · verified clear air", status: "verified", components: ["Covered double-height area", "Covered double-height capacity"] },
    vertical.samples, vertical.cells);
  const verticalResult = result(ctx, floor, "verticallyIntegrated", "Vertically Integrated", published("verticallyIntegrated"), [
    metric("Covered double-height capacity", "clamp(clear volume / 6,400 ft³)", vertical.volume, clamp(vertical.volume / DOUBLE_HEIGHT_VOLUME_REFERENCE), .5, "ft³", ["ref-vi-air"]),
    metric("Covered double-height area", "clamp(double-height floor area / F)", vertical.area, share(vertical.area, floor.area), .5, "ft²", ["ref-vi-air"]),
  ], [volumeLayer], { doubleHeightFt2: vertical.area, doubleHeightFt3: vertical.volume,
    doubleHeightPercent: floor.area ? 100 * vertical.area / floor.area : null, doubleHeightRegions: vertical.groups.length,
    regionDistribution: vertical.groups.map(g => "level " + g[0].levelId + " · " + sampleArea(g).toFixed(1) + " ft² · " + sampledCellVolume(g, vertical.cells).toFixed(1) + " ft³").join(" / "),
    airRejectedFt2: vertical.rejectedAir, smallFragmentsExcludedFt2: vertical.rejectedFragments },
  ["At least 16 ft of covered clear air and a 16 ft² connected footprint are required. Single-storey spaces qualify. The absolute 6,400 ft³ benchmark corresponds to 400 ft² at 16 ft."]);
  return [openResult, visualResult, circulationResult, verticalResult].map(descriptor => ({
    ...descriptor, evidence: descriptor.evidence ? { ...descriptor.evidence, reviewLayers: data.reviewLayers } : undefined,
  }));
}
