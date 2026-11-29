import { CASCADED, CASCADED_FIELD, carvingRuleFor, cascadeCarvingRule, cascadeColumnGrid, cascadeCutRule, cascadePlateHalves, cascadeRunRule, usesTierGuides } from "./cascaded-runs";
import type { IntersectionPlacement } from "../architecturalConnections";
import type { OfficeField, OfficePlan, OfficePlate, OfficeSlot, Pt } from "./contracts";
import type { ScoreUndulatingCrossing } from "./folded-undulating-base-cuts";
import { baseCarvingRule, levelJoinRule, roofClearanceRule, slabRule, tierPlacementRule, undulatingPlateOffsetError, undulatingTierCountError } from "./folded-undulating-work-surface.rules";
import { undulatingDimensionError, undulatingDimensions } from "./folded-undulating-dimensions";
import { planUndulatingTierWalls } from "./folded-undulating-tier-walls";
import {
  plateCornerRule, orientationRule, cornerPairRule, columnGuideRule, cutBayGuideRule, cutGuideFitRule,
  tierCopyRule, tierTipRule, wallGuideRule, footprintRule, columnGridRule, columnRule, tierPlateRule,
  GUIDE_CLEARANCE, letterBounds, rotate, outerCornerTip, markCutGuides,
} from "./folded-undulating-guide-rules";

export const UNDULATING_STARTER_FIELD = footprintRule.defaultField;
export const UNDULATING_CORNER_GUIDE_SIZE = plateCornerRule.roofGuideSize;
export const UNDULATING_MIN_COLUMN_SIZE = columnGuideRule.minimumSize;
export const UNDULATING_MIN_COLUMN_GRID_SPACING = columnGridRule.minimumSpacing;
export const undulatingMainGuideError = plateCornerRule.fitsMain;
export const undulatingColumnSizeError = columnGuideRule.sizeError;
export const undulatingColumnGridError = columnGridRule.spacingError;
export { undulatingPlateOffsetError, undulatingTierCountError };
export const UNDULATING_PLATE_OFFSETS = tierPlacementRule.spacingPresets;
export const UNDULATING_DEFAULT_PLATE_OFFSET = tierPlacementRule.defaultSpacing;
export const undulatingMinimumPlateOffset = (floorThickness: number) => roofClearanceRule.minimumSpacing(floorThickness);
export const undulatingMaximumPlateOffset = (height: number, floorThickness = undulatingDimensions().floorThickness) =>
  roofClearanceRule.maximumSpacing(height, floorThickness);

function checkTypology(typology: string) {
  if (!usesTierGuides(typology)) throw Error("Wrong workspace rules module: " + typology);
}

function offsetPlates(
  guideGroups: number[][], slots: OfficeSlot[], ground: OfficePlate, roof: OfficePlate, field: OfficeField,
  offset: number, assignment?: ReturnType<typeof tierPlacementRule.assign>,
) {
  const { above, below, assignedTiers } = assignment ?? tierPlacementRule.assign(guideGroups.length, field, offset, ground.thickness);
  const lift = roofClearanceRule.lift(below, offset);
  const clearance = roof.zTop - roof.thickness - (ground.zTop + lift + above * offset);
  const offsetSize = undulatingDimensions(field.undulatingDimensions).offsetGuideSize;
  const offsetGuideGroups = tierCopyRule.copy(guideGroups, slots, ground, lift, assignedTiers, offset, offsetSize);
  const plates = tierPlateRule.fromGuides(offsetGuideGroups, slots, ground);
  return { plates, offsetGuideGroups, lift, above, below, assignedTiers, clearance };
}

function dimensionRange(values: number[]) {
  if (!values.length) return "none";
  const min = Number(Math.min(...values).toFixed(3)), max = Number(Math.max(...values).toFixed(3));
  return min === max ? `${min} ft` : `${min}–${max} ft`;
}

function planCandidate(
  typology: string,
  rotation: number,
  center: [number, number, number],
  field: OfficeField = typology === CASCADED ? CASCADED_FIELD : UNDULATING_STARTER_FIELD,
  scoreCirculation?: ScoreUndulatingCrossing,
): OfficePlan {
  checkTypology(typology);
  const halfSide = footprintRule.halfSide(field);
  const cascaded = typology === CASCADED;
  const halves: Pt = cascaded ? cascadePlateHalves(field, rotation) : [halfSide, halfSide];
  const [hx, hy] = halves;
  const corners: Pt[] = cascaded ? [[-hx,-hy],[hx,-hy],[hx,hy],[-hx,hy]] : footprintRule.corners(halfSide);
  const bottom = center[2] - field.height / 2;
  const top = center[2] + field.height / 2;
  const dimensions = undulatingDimensions(field.undulatingDimensions);
  const dimensionError = undulatingDimensionError(field.undulatingDimensions) ?? undulatingMainGuideError(field, dimensions.mainGuideSize);
  if (dimensionError) throw Error(dimensionError);
  const elevations = slabRule.levels(bottom, top, dimensions.floorThickness);
  const box = letterBounds();
  const slots: OfficeSlot[] = [];
  const plates = elevations.map(([role, zTop, thickness]) => {
    const scale = role === "roof" ? UNDULATING_CORNER_GUIDE_SIZE : dimensions.mainGuideSize;
    const guides = plateCornerRule.place(corners, center, rotation, zTop - thickness / 2, scale, role);
    slots.push(...guides.map(guide => guide.slot));
    const polygon = guides.map(guide => guide.tip);
    return slabRule.fromTips(role, polygon, zTop, thickness);
  });
  const orthogonal = Number.isFinite(rotation) && Math.abs(rotation - orientationRule.snap(rotation)) < 1e-8;
  const separated = slabRule.accepts(plates[0], plates[1], top, dimensions.floorThickness);
  const guidesFit = 2 * halfSide >= Math.max(dimensions.mainGuideSize, UNDULATING_CORNER_GUIDE_SIZE) * Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 2;
  const inField = guidesFit && orthogonal && separated && plates.every(plate => plate.polygon.every(([x, y]) =>
    Math.abs(x - center[0]) <= field.width / 2 && Math.abs(y - center[1]) <= field.depth / 2));

  const [ground, roof] = plates;
  const groundGuides = slots.filter(slot => slot.undulatingPlateRole === "ground");
  const roofGuides = slots.filter(slot => slot.undulatingPlateRole === "roof");
  const { pairs, paired } = cornerPairRule.match(groundGuides, roofGuides);
  const size = field.undulatingColumnSize ?? columnGuideRule.defaultSize;
  const spacing = field.undulatingColumnGridSpacing ?? (cascaded ? cascadeCutRule.defaultGridSpacing : columnGridRule.defaultSpacing);
  const sizeError = undulatingColumnSizeError(field, size);
  const spacingError = sizeError ?? undulatingColumnGridError(size, spacing, cascaded ? undefined : field);
  const halfLWidth = (box.max.x - box.min.x) / 2;
  const halfLDepth = (box.max.y - box.min.y) / 2;
  const filledLProfile = columnRule.filledProfile(halfLWidth, halfLDepth);
  const halfFooting = size * Math.max(halfLWidth, halfLDepth);
  const [p0, p1, p2] = ground.polygon;
  const plateSide = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const [midX, midY] = [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2];
  const grid = paired && separated && inField && !spacingError
    ? (cascaded ? cascadeColumnGrid(field, halves).grid : columnGridRule.layout(plateSide, halfFooting, spacing)) : undefined;
  const columns: OfficePlate[] = grid?.anchors.map((anchor, index) => {
    const [x, y] = rotate(anchor, rotation);
    const columnX = midX + x, columnY = midY + y;
    const { lower, upper } = columnGuideRule.nearest(columnX, columnY, pairs);
    const guide = columnGuideRule.place(columnX, columnY, bottom, lower.rz, size);
    slots.push(guide);
    return columnRule.extrude(guide, filledLProfile, bottom, upper, index);
  }) ?? [];
  const gridFits = grid !== undefined && columns.length === grid.nRows * grid.nCols
    && columns.every(column => column.polygon.every(([x, y]) =>
      Math.abs(x - midX) <= (cascaded ? field.width / 2 : plateSide / 2 + GUIDE_CLEARANCE)
      && Math.abs(y - midY) <= (cascaded ? field.depth / 2 : plateSide / 2 + GUIDE_CLEARANCE)));
  const cascade = cascaded && gridFits && grid ? cascadeRunRule.plan(grid, halves, field, rotation) : undefined;
  const carving = cascade ? markCutGuides(cascade, halves, [midX,midY], rotation, groundGuides[0].z, slots, field, cascadeCutRule.outline) : gridFits && grid
    ? cutBayGuideRule.mark(grid,plateSide/2,halfFooting+columnGridRule.footingClearance,[midX,midY],rotation,groundGuides[0].z,slots,columns,field,scoreCirculation)
    : undefined;
  const retained = carving ? carving.retained/carving.original : 1;
  const areaRule = carvingRuleFor(typology);
  const retainedFits = areaRule.acceptsRetained(retained, cascaded ? 1e-12 : 0);
  const stripFree = carving?.untrimmed === 0;
  const offset = field.undulatingPlateOffset ?? (cascaded ? cascadeRunRule.defaultSpacing : UNDULATING_DEFAULT_PLATE_OFFSET);
  const offsetError = undulatingPlateOffsetError(field.height, offset, ground.thickness);
  const guides = carving?.guideGroups ?? [];
  const requestedTiers = (field.undulatingPositiveTiers ?? 0) + (field.undulatingNegativeTiers ?? 0);
  const tierError = offsetError ?? cascade?.error
    ?? undulatingTierCountError(field.height, offset, field.undulatingPositiveTiers, field.undulatingNegativeTiers, ground.thickness)
    ?? (guides.length && requestedTiers > guides.length
      ? `Each tier needs a cut-bay plate. This design supports up to ${guides.length} total tiers.` : undefined);
  const undulation = !tierError && guides.length
    ? offsetPlates(guides, slots, ground, roof, field, offset, cascade)
    : undefined;
  if (undulation?.lift) {
    ground.zTop += undulation.lift;
    for (const slot of slots) {
      if (slot.undulatingPlateRole === "ground" || slot.undulatingPlateRole === "cut") slot.z += undulation.lift;
    }
  }
  const raisedPlates = undulation?.plates ?? [];
  const { walls: tierWalls, joins, flushPanels } = planUndulatingTierWalls(ground, carving?.voids ?? [], raisedPlates, slots, box,
    dimensions.wallGuideSize, 2 * (halfFooting + columnGridRule.footingClearance), dimensions.wallThickness);
  const offsetGuideGroups = undulation?.offsetGuideGroups;
  const alignedTips = offsetGuideGroups?.reduce((count, group, i) => count + tierTipRule.align(raisedPlates[i], group, slots), 0) ?? 0;
  const wallWidths = tierWalls.map(({polygon}) => Math.hypot(polygon[3][0] - polygon[0][0], polygon[3][1] - polygon[0][1]));
  const copiesFit = Boolean(guides.length) && offsetGuideGroups?.length === guides.length && offsetGuideGroups.every((group, i) =>
    group.length === 4 && new Set(group).size === 4 && group.every((id, j) => {
      const copy = slots[id], source = slots[guides[i][j]], plate = raisedPlates[i];
      return copy.undulatingPlateRole === "offset" && copy.rz === source.rz
        && Math.abs(copy.z - (plate.zTop - plate.thickness / 2)) < GUIDE_CLEARANCE
        && Math.abs(source.z - (ground.zTop - ground.thickness / 2)) < GUIDE_CLEARANCE;
    }));
  const cutGroupsFit = guides.length > 0 && guides.every(group => {
    const tips = group.map(i => outerCornerTip(slots[i]));
    const edges = tips.map(([x, y], j) => {
      const next = tips[(j + 1) % tips.length];
      return Math.hypot(next[0] - x, next[1] - y);
    });
    const cap = cutGuideFitRule.fit(dimensions.mainGuideSize, Math.min(...edges));
    return group.length === 4 && new Set(group).size === 4 && group.every((id, j) => {
      const guide = slots[id], next = tips[(j + 1) % tips.length];
      const angle = Math.atan2(next[1] - tips[j][1], next[0] - tips[j][0]);
      return guide.prefer === "L" && Math.cos(angle - guide.rz * Math.PI / 180) > 1 - GUIDE_CLEARANCE
        && guide.scale > 0 && guide.scale <= cap + GUIDE_CLEARANCE;
    });
  });
  const columnLs = slots.filter(slot => slot.undulatingPlateRole === "column");
  const columnsAligned = gridFits && columnLs.length === columns.length && columns.every((column, i) => {
    const guide = columnLs[i], [p, , q] = column.polygon;
    return guide.prefer === "L" && guide.scale === size && guide.rz === columnGuideRule.nearest(guide.x, guide.y, pairs).lower.rz
      && Math.hypot(guide.x - (p[0] + q[0]) / 2, guide.y - (p[1] + q[1]) / 2) < GUIDE_CLEARANCE
      && Math.abs(guide.z - bottom - columnGuideRule.depth / 2) < GUIDE_CLEARANCE;
  });
  const panels = tierWalls.map(wall => wallGuideRule.validate(wall, slots, box, dimensions.wallGuideSize));
  const tiers = raisedPlates.map(p => (p.zTop - ground.zTop) / offset);
  const tiersFit = undulation && tierPlacementRule.accepts(tiers, undulation, guides.length, field)
    && (!cascade || cascadeRunRule.accepts(tiers, raisedPlates, ground, tierWalls, cascade.above, cascade.below));
  const highest = raisedPlates.reduce((z, p) => Math.max(z, p.zTop), ground.zTop);
  const lowest = raisedPlates.reduce((z, p) => Math.min(z, p.zTop - p.thickness), ground.zTop - ground.thickness);
  const roofClearance = roof.zTop - roof.thickness - highest;
  const circulation = carving?.circulation;
  const levelsFit = Boolean(undulation && roofClearanceRule.accepts(undulation.clearance, GUIDE_CLEARANCE))
    && raisedPlates.every(plate => plate.zTop - plate.thickness >= bottom - GUIDE_CLEARANCE
    && plate.zTop <= roof.zTop - roof.thickness + GUIDE_CLEARANCE
    && Math.abs(plate.zTop - ground.zTop) >= ground.thickness);
  return {
    typology, rotation, plates: [...plates, ...columns, ...raisedPlates, ...tierWalls], slots, voids: carving?.voids??[], links: [],
    undulatingCutGuideGroups:carving?.guideGroups,
    undulatingOffsetGuideGroups: offsetGuideGroups,
    checks: [
      { label: "Corner L guides", status: plateCornerRule.accepts(groundGuides, ground, dimensions.mainGuideSize) && plateCornerRule.accepts(roofGuides, roof, plateCornerRule.roofGuideSize) ? "pass" : "fail", detail: `Four ${dimensions.mainGuideSize} ft Ls at the base and four ${UNDULATING_CORNER_GUIDE_SIZE} ft Ls at the roof.` },
      { label: "Right-angle orientation", status: orthogonal && [groundGuides, roofGuides].every(group => group.every((guide, i) => guide.rz === orientationRule.heading(rotation, i))) ? "pass" : "fail", detail: `The footprint is rotated ${rotation}°. Consecutive perimeter Ls turn inward in 90° increments.` },
      { label: "Nearest corner pairs", status: paired ? "pass" : "fail", detail: "Each base L pairs with the nearest roof L in plan. All four pairs align vertically." },
      { label: "Base and roof from corner Ls", status: separated ? "pass" : "fail", detail: `The main and displaced floor plates are ${ground.thickness} ft thick. The roof is ${roof.thickness} ft thick.` },
      { label: "Field envelope", status: inField ? "pass" : "fail", detail: "The plates and their corner guides must fit within the selected field." },
      { label: "Column grid", status: gridFits ? "pass" : "fail", detail: grid
        ? `${grid.nCols} × ${grid.nRows} grid positions at ${Number(grid.spacingX.toFixed(4))} ft on center in X and Y (${spacing} ft selected). All profiles fit within the original plate boundary.`
        : spacingError ?? "A column grid needs four aligned corner pairs and two plates within the field." },
      { label: "Column L guides", status: columnsAligned ? "pass" : "fail",
        detail: `${columnLs.length} single Ls on ${columns.length} column profiles. The selected L size is ${size} ft. Each guide is seated ${columnGuideRule.depth / 2} ft above the field floor.` },
      { label: "Columns reach the roof", status: gridFits && columns.every(column => columnRule.reaches(column, bottom, roof)) ? "pass" : "fail", detail: gridFits
        ? `All ${columns.length} grid columns start at the field floor with one ${size} ft L guide each and connect to the roof. The base carving adds no separate slab pads.`
        : "Resolve the column grid before generating its roof connections." },
      { label: "Grid cut L guides", status: carving?.guideGroups.length ? "pass" : "fail", detail: carving?.guideGroups.length
        ? `Four corner Ls mark each of the ${carving.guideGroups.length} selected cut groups. ${carving.edgeCuts} of ${carving.openings} openings reach the slab bounds.`
          +(field.undulatingCutSeed===undefined?"":` Cut seed ${field.undulatingCutSeed}.`)
        : "The column grid leaves no usable bays for L cuts." },
      { label: "Cut guide fit", status: cutGroupsFit ? "pass" : "fail",
        detail: `${guides.length} four-corner cut groups. ${guides.flat().filter(i => slots[i].undulatingPlateRole === "ground").length} corner references reuse a main-plate L. Fitted cut L sizes: ${dimensionRange(guides.flat().map(i => slots[i].scale))}.` },
      { label: "Offset plate L guides", status: copiesFit ? "pass" : "fail", detail: copiesFit
        ? `Each of the ${guides.length} cut bays keeps its original corner Ls at the main slab. Four copied Ls align to finished tier corners, using a ${dimensions.offsetGuideSize} ft target. Fitted L sizes: ${dimensionRange(offsetGuideGroups!.flatMap(group => group.map(i => slots[i].scale)))}.`
        : tierError ?? "Each offset plate needs four L guides copied from its main slab cut bay." },
      { label: "Registered tier L tips", status: copiesFit && alignedTips === guides.length * 4 ? "pass" : "fail",
        detail: `${alignedTips} of ${guides.length * 4} copied tips fit matching convex corners on the finished tier outlines.` },
      { label: "Interior wall L guides", status: panels.length && panels.every(p => p.corners) ? "pass" : "fail",
        detail: `${tierWalls.length * 4} inward-facing Ls mark the four elevation corners of ${tierWalls.length} interior wall panels, using a ${dimensions.wallGuideSize} ft target. Fitted L sizes: ${dimensionRange(tierWalls.map(wall => slots[wall.undulatingWall!.guides[0]].scale))}.` },
      { label: "Wall guide fit", status: panels.length && panels.every(p => p.fit) ? "pass" : "fail",
        detail: `${panels.filter(p => p.fit).length} of ${panels.length} panels have inward-pointing guide arms and guide depths within the panel. The guide planes face the lower floor.` },
      { label: "Interior tier walls", status: tierWalls.length && flushPanels === tierWalls.length ? "pass" : "fail", detail: tierWalls.length
        ? `${flushPanels} of ${tierWalls.length} panels face the lower floor and finish flush along the higher plate edge. Wall thickness target ${dimensions.wallThickness} ft, built ${dimensionRange(wallWidths)}. The outer perimeter stays open.`
        : "The layout needs an interior edge between two different plate elevations." },
      { label: "Base plate retained area", status: retainedFits && stripFree ? "pass" : "fail", detail: retainedFits && carving
        ? stripFree
          ? `${carving.retained.toFixed(2)} of ${carving.original.toFixed(2)} sq ft retained on the main slab (${(retained*100).toFixed(2)}%). ${cascade?.target ? cascadeCarvingRule.targetDescription(cascade.target) : "All eligible footing strips are clear."}`
          : `The planner could not find a strip-free layout with ${areaRule.retainedPercentRange}% of the main slab at these settings. Try a smaller column L or another grid spacing.`
        : cascade?.error ?? `This grid retains ${(retained*100).toFixed(2)}% of the main slab after carving. Try a smaller column L or another grid spacing to retain ${areaRule.retainedPercentRange}%.` },
      ...(field.undulatingPreserveCirculation ? [{
        label: "Main plate circulation",
        status: circulation ? "pass" as const : "fail" as const,
        detail: circulation
          ? `One continuous floor area reaches opposite ${circulation.toUpperCase()} sides along the plate grid and connects the retained areas around columns and cuts.`
          : "No continuous route across opposite sides of the main plate was found for this arrangement. Try another design or change the column grid.",
      }] : []),
      { label: "Occupied plate tiers", status: tiersFit ? "pass" : "fail", detail: undulation
        ? `${cascade ? "One rising run and one descending run, with one whole bay at each step. " : ""}${raisedPlates.length} bays occupy ${undulation.above} tiers above and ${undulation.below} below the main slab, at ${offset} ft intervals. Requested counts: ${field.undulatingPositiveTiers ?? "Auto"} above, ${field.undulatingNegativeTiers ?? "Auto"} below.`
        : tierError ?? "The cut pattern supplies no tier plate." },
      { label: "Tier lift and roof clearance", status: levelsFit && Math.abs(lowest - bottom) < GUIDE_CLEARANCE
          && roofClearanceRule.accepts(roofClearance, GUIDE_CLEARANCE) ? "pass" : "fail",
        detail: `Main slab lift ${undulation?.lift ?? 0} ft. Lowest slab underside ${Number((lowest-bottom).toFixed(4))} ft above the field floor. Highest plate surface to roof underside ${Number(roofClearance.toFixed(4))} ft (minimum ${roofClearanceRule.minimum} ft).` },
      { label: "Shared grid edges", status: copiesFit && levelJoinRule.accepts(joins) ? "pass" : "fail",
        detail: joins.missedLength > 0 ? `${joins.missedLength.toFixed(4)} ft of shared edges missed their column line.`
          : joins.pairs ? `${joins.pairs} equal-height bay pairs meet along ${joins.length.toFixed(2)} ft of shared column grid lines.`
          : "This layout has no adjacent equal-height bays sharing a carved edge." },
      {
        label: "Undulating cut-bay plates",
        status: undulation && levelsFit && copiesFit && raisedPlates.every(p => tierPlateRule.accepts(p, ground)) ? "pass" as const : "fail" as const,
        detail: undulation && levelsFit && copiesFit
          ? `${raisedPlates.length} cut-bay plates start at four copied L tips each. Joins and step faces finish their outlines. ${alignedTips} Ls mark finished corners on slabs ${ground.thickness} ft thick. Their finished outer outlines contain ${raisedPlates.reduce((sum, p) => sum + p.polygon.length, 0)} corners in total.`
          : tierError ?? "The cut-bay plates could not fit between the field floor and roof.",
      },
    ],
    operations: [
      "Set four inward-facing Ls on the base and repeat their placement at the roof.",
      "Extrude a solid slab from the four exterior guide corners at each level.",
      "Pair base and roof Ls by nearest plan distance. Fit an equal XY column grid within the corner-defined plate footprint.",
      "Place one L at the field floor at every grid point. Fill its profile and extrude it up to the roof.",
      ...(field.undulatingCutSeed===undefined?[]:[cascade ? `Choose the main bays and cascading paths from seed ${field.undulatingCutSeed}.` : `Choose base cut bays in the seeded order for this study (${field.undulatingCutSeed}).`]),
      "Place four Ls per selected bay and extend its outer corners to the slab bounds.",
      cascade ? "Carve the union of the individual bay outlines traced by the cut-guide tips." : "Trim eligible rim and shared strips. Remove narrow slab ties and any isolated slab cells around columns.",
      ...(field.undulatingPreserveCirculation ? ["Keep a continuous route across opposite sides of the main plate, connecting its floor area around the cuts and columns."] : []),
      ...(cascade ? [cascadeRunRule.requirements[0]] : []),
      ...(undulation ? [`Copy each cut bay's four corner Ls to its assigned tier and align the tips to the finished plate corners. Reserve at least ${roofClearanceRule.minimum} ft above the highest plate and lift the lower assembly only as needed.`] : []),
      "Align neighboring equal-height plates at the shared column grid line. At each step, extend the higher plate to the outward wall face and fill the wall beneath it between four vertical L tips.",
    ],
  };
}

export function planOfficeWorkspace(
  typology: string, rotation: number, center: [number, number, number], field: OfficeField = typology === CASCADED ? CASCADED_FIELD : UNDULATING_STARTER_FIELD,
): OfficePlan {
  if (typology === CASCADED) return planCandidate(typology, rotation, center, field);
  return baseCarvingRule.selectPlan(score => planCandidate(typology, rotation, center, field, score),
    field.undulatingPreserveCirculation === true, field.undulatingColumnSize ?? columnGuideRule.defaultSize);
}

export function resolveOfficePlan(
  typology: string,
  center: [number, number, number],
  preferredRotation = 0,
  field: OfficeField = typology === CASCADED ? CASCADED_FIELD : UNDULATING_STARTER_FIELD,
) {
  const rotation = orientationRule.snap(preferredRotation);
  return planOfficeWorkspace(typology, rotation, center, field);
}

export function officePlanReady(plan: OfficePlan) {
  return plan.checks.every(check => check.status === "pass");
}

export function arrangeOfficeLetters(
  source: IntersectionPlacement[],
  typology: string,
  _thicknessPercent = 12,
  center: [number, number, number] = [0, 0, 0],
  field: OfficeField = typology === CASCADED ? CASCADED_FIELD : UNDULATING_STARTER_FIELD,
) {
  // The common registry passes thickness percent. These rules size solids in feet.
  void _thicknessPercent;
  const savedRotation = orientationRule.savedRotation(source);
  return arrangeTierGuidePlan(resolveOfficePlan(typology, center, savedRotation, field),field);
}

export function tierGuidePlacements(slots:OfficeSlot[],floorThickness:number):IntersectionPlacement[] {
  const box = letterBounds();
  const guideDepth = (thickness: number) => (thickness - 2 * GUIDE_CLEARANCE) / (box.max.z - box.min.z);
  return slots.map(({ prefer, scale, ...slot }) => ({
    ...slot, letter: prefer, scale, scaleX: 1, scaleY: 1, scaleZ: slot.scaleZ ?? guideDepth(slot.undulatingPlateRole === "roof" ? slabRule.roofThickness : slot.undulatingPlateRole === "column" ? columnGuideRule.depth : floorThickness) / scale,
  }));
}

/** Check the submitted poses before a refit can replace them in a saved study. */
export function undulatingGuideEditError(source: IntersectionPlacement[], fitted: IntersectionPlacement[], previous?: OfficePlan) {
  const ground = previous?.plates.find(p => p.role === 'ground');
  const saved = previous?.slots.length && ground ? tierGuidePlacements(previous.slots, ground.thickness) : undefined;
  const poseKeys = ['x','y','z','rx','ry','scale','scaleX','scaleY','scaleZ'] as const;
  const close = (a: number, b: number) => Math.abs(a-b) <= 1e-6;
  const submittedHeading = orientationRule.savedRotation(source);
  const rotation = orientationRule.snap(submittedHeading);
  const transforms = new Set<string>([...poseKeys,'rz','rotationOrder']);
  function identity(p: IntersectionPlacement) {
    return JSON.stringify(Object.entries(p).filter(([k,v]) => !transforms.has(k) && v !== undefined)
      .sort(([a],[b]) => a.localeCompare(b)));
  }

  function mismatch(reference: IntersectionPlacement[], allowHeading: boolean) {
    if (reference.length !== source.length) return -1;
    const starting = orientationRule.savedRotation(reference);
    const turn = rotation - starting;
    function matchesHeading(p: IntersectionPlacement, guide: IntersectionPlacement) {
      if (close(p.rz,guide.rz)) return true;
      if (!allowHeading || turn === 0 || p.undulatingPlateRole !== 'ground') return false;
      if (close(guide.rz,p.rz+turn)) return true;
      // Only the starting heading owns the snap to the nearest quarter turn.
      return close(p.rz,starting) && close(guide.rz,submittedHeading);
    }
    const remaining = new Map(reference.map(p => [p,identity(p)]));
    for (const [index, guide] of source.entries()) {
      const key = identity(guide);
      const match = reference.find(p => remaining.get(p) === key
        && (p.rotationOrder ?? 'XYZ') === (guide.rotationOrder ?? 'XYZ')
        && poseKeys.every(axis => close(p[axis], guide[axis])) && matchesHeading(p,guide));
      if (!match) return index;
      remaining.delete(match);
    }
    return undefined;
  }

  const fittedMismatch = mismatch(fitted, false);
  if (fittedMismatch === undefined) return;
  const index = saved ? mismatch(saved, true) : fittedMismatch;
  if (index === undefined) return;
  if (index < 0) return 'Undulating guide count differs from the saved and refitted layouts. Restore the guide set or use New Design.';
  const role = source[index].undulatingPlateRole ?? 'unassigned';
  return 'Undulating guide ' + (index+1) + ' (' + role + ') has an edit the rules cannot preserve. Change the starting main-plate L heading to turn the layout, or use the spacing and size controls.';
}

export function arrangeTierGuidePlan(officePlan: OfficePlan, field: OfficeField) {
  const placements=tierGuidePlacements(officePlan.slots,undulatingDimensions(field.undulatingDimensions).floorThickness);
  return {
    placements,
    sequence: placements.map((_, index) => index),
    preservedPairs: [] as number[][],
    overlapFractions: [] as number[],
    riseFractions: [] as number[],
    officePlan,
    operations: officePlan.operations,
    supported: officePlanReady(officePlan),
    sourcePolicy: officePlan.cascadeHeadings ? "v-run-guides-with-plate-and-wall-corner-ls" : "corner-ls-guide-main-plates-columns-offset-plates-and-interior-tier-walls",
  };
}
