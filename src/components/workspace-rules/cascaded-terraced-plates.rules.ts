import { area, checkRisingEdge, cascadeFloorCorners, resolveVHeadings, risingFieldEdge, connectorCorners, finishTerminalPlate, fitCascadePlatforms, forkOffset, tierSections, trialRunVs, workspaceExtensions } from "./cascaded-layout";
import type { OfficeCheck, OfficeField, OfficePlan, OfficePlate, Pt } from "./contracts";
import { CASCADED_FIELD, cascadeAutoCoverageRatio, cascadeBaseAngles, cascadeConnectorShare, cascadeFitRule, cascadePlatformRule, cascadeRunRule, cascadeSideLandingRule, cascadeTierAllocation, defaultCascadeBaseAngle } from "./cascaded-runs";
import { checkRunVBounds, placeRunV, restoreRunVs, runFromV, runVBearing, sameRunFit } from "./cascaded-v-guides";
import { cascadeCorners, cascadeRunReaches, checkSavedTierStations, savedCascadeCornerOffsets } from "./cascaded-corner-guides";
import { anchorResizedCascadeLs, checkDerivedCascadeEdits, cascadeRotationWarnings } from "./cascaded-derived-guides";
import { cascadeExtensionTracer } from "./cascaded-extension-guides";
import { cascadeGuideSizeFailures, cascadeGuideSizing } from "./cascaded-guide-sizes";
import { fitWallGuideSeat, fitEditedWallGuide, savedWallOffsets } from "./cascaded-wall-guides";
import { assertCascadeRoofSeats, cascadeWallRules } from "./cascaded-wall.rules";
import { cascadeFootprintArea, cascadedFloorEdges, cascadedPerimeterCorners, cascadedRoofCuts, checkCascadeRoofGuides, checkFinishedCascadeRoof, fitCascadeCornerL } from "./cascaded-roof";
import { plateCornerRule, tierCopyRule, tierPlateRule, wallGuideRule } from "./folded-undulating-guide-rules";
import { roofClearanceRule, slabRule } from "./folded-undulating-work-surface.rules";

const rule = (title: string, label: string, requirement: string) => ({title, labels:[label], requirements:[requirement]});

type RuleDefinition = ReturnType<typeof rule>;

// Older boards without embedded requirements look up the wording for their saved version.
function clarify(previousDefinition: RuleDefinition, detail: string) {
  return {previousDefinition, definition: {...previousDefinition, requirements:[...previousDefinition.requirements,detail]}};
}

export const cascadeLetterRules = {
  forkAngle: {
    ...clarify(rule("Set the fork angle with two horizontal Vs", "Base angle", `At the base slab midplane, aim the right outer arm of the rising V and the left outer arm of the descending V along their runs. The complete V glyph must fit inside the field. A manual angle fixes the angle between those arms. Reopened studies and their edited drafts keep the saved seed. Auto tests all five angles and selects by seed among fits meeting the connector share target or the smallest excess found among the tested layouts, with at least ${100*cascadeAutoCoverageRatio}% of the best eligible floor area. If none of the permitted angles fits, also try the requested minimum gap as a proportion of the selected or minimum platform width.`),
      "Each saved outer-arm heading must lie on a 15° increment. The included angle must remain eligible for the fitted field and settings."),
    angles: cascadeBaseAngles,
    defaultAngle: defaultCascadeBaseAngle as typeof defaultCascadeBaseAngle,
    trialPair: trialRunVs,
    resolveHeadings: resolveVHeadings,
    place: placeRunV,
    restore: restoreRunVs,
    checkBounds: checkRunVBounds,
  },
  baseCorners: {
    definition: rule("Trace the widened base with main-plate Ls", "Connector guides", "On New Design, place the eight base Ls from the two V rails, platform width and fork gap. Fill the base through their tips. On regeneration, read the saved tips. If a base or tier corner L crosses the field boundary, turn it inward around the same tip at its fitted size. Each landing shares its starting edge with its first tier and V foot. Apply matching V and L moves once and reject conflicting positions. Warn when an independent corner L rotation is discarded. The receiving edge controls its orientation."),
    fromRails: connectorCorners,
    resolve: cascadeCorners,
    fitInsideField: fitCascadeCornerL,
    checkDerivedEdits: checkDerivedCascadeEdits,
    rotationWarnings: cascadeRotationWarnings,
  },
  roofCorners: {
    definition: {title:"Trace the roof perimeter and both run cuts",labels:["Roof guides","Roof run cuts"],requirements:["Project the combined floor perimeter to roof mid-depth. If a perimeter L crosses the field boundary, turn it about its tip to the nearest field-aligned orientation that fits at the same size. For each run, copy the tier Ls at the turns of its finished outline, including the terminal extension. Reuse coincident roof Ls and omit internal tier seams. Edit the defining floor edges to change these derived roof guides."]},
    floorEdges: cascadedFloorEdges,
    perimeterCorners: cascadedPerimeterCorners,
    size: plateCornerRule.roofGuideSize,
  },
  platforms: {
    ...clarify({title:"Mark each finished platform",labels:["Run guides","Platform dimensions"],requirements:["Trace four corners per tier. Use the same width for both runs and the base end. First fit 10 ft minimum width, tier length and connector depth. If that fails on a rectangle with a 20 ft short side, try Auto widths in 3-inch steps down to 5 ft 3 in and use the widest that fits. On a 20 ft square, allow a 5 ft 3 in minimum for width and tier length. Keep the connector at least 10 ft deep and honor any selected width, angle and fork gap."]},
      "Each tier must also be at least one wall thickness long. Measure the distance along its V arm between adjoining shared edges."),
    dimensions: cascadePlatformRule,
    minimumTierLength(fittedMinimum: number, wallThickness: number) {
      return Math.max(fittedMinimum, wallThickness);
    },
  },
  sharedEdges: {
    definition: rule("Share tier edges across elevations", "Copied guides", "Use each saved tier L tip and its copies to locate a single transverse edge. Match saved Ls by their receiving edge regardless of guide order. Recover the landings and shared stations of older six-corner connectors from the saved floor boundaries. Report saved L adjustments when a new tier count removes their edge. Flag edits with no identifiable receiving edge. When a V and tier L move together, apply their shared motion once. Sliding that edge along the V arm updates both adjoining plates. Reject conflicting edits or spacing below the fitted tier-length minimum."),
    sections: tierSections,
    savedOffsets: savedCascadeCornerOffsets,
    editedReaches: cascadeRunReaches,
    checkStations: checkSavedTierStations,
  },
  tierGuides: {
    definition: rule("Seat the copied guides", "Tier guide elevations", "Seat the copied guides halfway through the assigned slab. The receiving plate sets the elevations of V, plate and extension guides. Use tier controls to change those elevations."),
    copy: tierCopyRule.copy,
  },
  runAlignment: {
    ...clarify(rule("Keep successive sections aligned", "Run alignment", "Every station advances along its own run’s outward bearing. When the rising run is parallel to a field edge, place its outer guide tips on that boundary."),
      "For a field-parallel rising run, use the physical field boundary on the right side of its outward bearing."),
    fromV: runFromV,
    fieldEdge: risingFieldEdge,
    bearing: runVBearing,
  },
  wallGuides: {
    ...clarify(rule("Place the wall guides", "Wall guides", "Set four upright Ls per panel. On the exterior of the base and its level extensions, keep the lower Ls at the field floor. Place the upper tips inside the retained roof. Where the inset line between the upright Ls crosses a terrace opening, split the panel and give each segment its own four Ls. Keep the lower and upper Ls at each plumb end on their own side of the roof-opening split. They may slide back along their panel. Move the defining plate L to relocate the joint. Stop the segment under the opening at the base and seat the adjoining terrace panel on its floor. Along the open terraces, the upper pair meets its receiving floor. Give each inner pocket panel four additional upright Ls on its terrace-facing surface. A saved plan edit to an exterior or pocket wall L moves its end in plan. Edit the adjoining plate Ls to move a derived step wall. The receiving levels set the wall heights. Flag independent wall L rotations that the panel discards."),
      "At a beveled wall end, place the L halfway into the usable wall depth. Fit its ends to the span measured at three quarters of that depth."),
    corners: wallGuideRule,
    fitSeat: fitWallGuideSeat,
    savedOffsets: savedWallOffsets,
    fitEdited: fitEditedWallGuide,
  },
  guideSizes: {
    definition: rule("Fit the L sizes", "Guide sizes", "Treat the selected sizes as upper bounds. Fit horizontal corner Ls to one third of their available edge span and wall Ls to the panel span, rise and thickness. Fit the initial Vs to the main guide limit, one third of the platform width and one third of the shortest fitted tier length. A saved V may be resized in plan while its glyph fits the field. The receiving slab or wall sets the guide depth. At extension contacts and field corners, place horizontal Ls at slab mid-depth. Use main L sizing for the level fills and tier L sizing for the two end plates."),
    sizing: cascadeGuideSizing,
    anchorResizes: anchorResizedCascadeLs,
    failures: cascadeGuideSizeFailures,
  },
  staggeredStarts: {
    definition: rule("Start each run at its V", "Staggered starts", "Fit the two V starts and run lengths to the field. " + cascadeFitRule.staggerRequirement + " At the exact fallback the descending landing is one wall thickness long and the rising landing keeps the seeded proportion. The descending landing must retain at least one wall thickness along its run after saved edits. From each outer-arm foot, place successive pairs of tier corner Ls along the arm at the selected platform width. Keep the saved V foot and heading when only letter sizing changes. When the run is refitted, carry the V displacement and turn into its new rail coordinates."),
    fitPlatforms: fitCascadePlatforms,
    fitter: cascadeFitRule,
    sameFit: sameRunFit,
    checkLanding(base: Pt[], direction: Pt, wallThickness: number) {
      const [forkCorner,landing]=base.slice(4,6);
      const landingDepth=(landing[0]-forkCorner[0])*direction[0]+(landing[1]-forkCorner[1])*direction[1];
      if(landingDepth<wallThickness-1e-7)
        throw Error(`Cascaded descending landing measures ${landingDepth.toFixed(2)} ft along its run and needs at least ${wallThickness} ft for the wall thickness. Move the descending landing away from the fork or reduce wall thickness.`);
    },
  },
};

function measureFloorArea(field: OfficeField, ground: OfficePlate, steps: OfficePlate[], finishedSteps: OfficePlate[],
  extensions: OfficePlate[], excessShare: number, rotation: number) {
  const endArea=finishedSteps.reduce((sum,p,i)=>sum+area(p.polygon)-area(steps[i].polygon),0);
  const floorArea=area(ground.polygon)+steps.reduce((sum,step)=>sum+area(step.polygon),0);
  const pct=100*area(ground.polygon)/floorArea;
  const fittedFootprint=cascadeFootprintArea([ground,...steps]);
  const coverage=100*fittedFootprint/(field.width*field.depth);
  const rear=extensions.find(p=>p.id==="cascade-rear-extension");
  const rearArea=rear ? area(rear.polygon) : 0;
  const addedArea=extensions.filter(p=>p!==rear).reduce((sum,p)=>sum+area(p.polygon),0);
  const countedPlates=[ground,...finishedSteps,...extensions.filter(p=>p!==rear)];
  const countedArea=cascadeFootprintArea(countedPlates);
  const totalCoverage=100*countedArea/(field.width*field.depth);
  const checks:OfficeCheck[]=[];
  function check(label:string, passes:boolean, detail:string) {
    checks.push({label,status:passes?"pass":"fail",detail});
  }
  const {minimum:low,preferredMaximum:target,constrainedMaximum:shareLimit}=cascadeConnectorShare;
  const allowedShare=target+excessShare;
  const minimumShare=100*low, maximumShare=100*Math.min(allowedShare,shareLimit);
  const shareFits=pct>=minimumShare-1e-6 && pct<=maximumShare+1e-6;
  const shareLimitPercent=pct<minimumShare?minimumShare:maximumShare;
  const precision=pct.toFixed(5)===shareLimitPercent.toFixed(5)?7:5;
  check("Base plate retained area",shareFits,shareFits
    ? `The connector occupies ${pct.toFixed(2)}% of the combined connector and tier area. The two runs occupy ${(100-pct).toFixed(2)}%.`+
      (excessShare>1e-10?` The smallest connector share found among the tested layouts was ${(100*allowedShare).toFixed(2)}% (target ${minimumShare}–${100*target}%).`:"")
    : `The connector occupies ${pct.toFixed(precision)}% of the combined connector and tier area, ${pct<minimumShare?"below the minimum":"above the maximum"} of ${Number(shareLimitPercent.toFixed(precision))}% for this layout. Move the connector or tier guides to ${pct<minimumShare?"increase":"reduce"} its share.`);
  check("Field coverage before extensions",Number.isFinite(coverage) && coverage>0 && coverage<=100+1e-6,
    `Before perimeter extensions, the connector and tiers cover ${fittedFootprint.toFixed(1)} sq ft (${coverage.toFixed(2)}% of the field). Floor rotation ${rotation}°.`);
  const finishedArea=countedPlates.reduce((sum,p)=>sum+area(p.polygon),0);
  check("Finished field coverage",totalCoverage>=coverage-1e-6 && totalCoverage<=100+1e-6 && countedArea<=finishedArea+1e-6,
    `${countedArea.toFixed(1)} sq ft (${totalCoverage.toFixed(2)}% of the field) in plan. Summed floor area is ${finishedArea.toFixed(1)} sq ft. The ${rearArea.toFixed(1)} sq ft rear join and the roof are excluded.`);
  return {checks, coverage, totalCoverage, rear, rearArea, addedArea, endArea, countedArea};
}

export const cascadeArchitectureRules = {
  roof: {
    definition: {title:"Fit the field envelope and carve the roof",labels:["Field envelope","Rising edge placement","Roof guides","Roof run cuts"],requirements:["Fit the floor assembly in 15° increments. On rectangular fields the seed can turn the fitted floor 180°. On square fields it can choose any of four quarter-turns. Draw the level roof through its perimeter Ls. Verify that each run’s projected footprint is open through the full thickness of the finished roof and that the remaining slab is intact.","If the positive run is parallel to a field edge, translate the fitted layout until the outer side of every rising plate lies on that edge. Preserve the platform widths and included base angle. Center oblique layouts on New Design. On regeneration, honor the saved guide positions and report the center offset of the connector and tiers before extensions."]},
    fromTips: slabRule.fromTips,
    cuts: cascadedRoofCuts,
    fieldCorners: cascadeFloorCorners,
    checkPlacement: checkRisingEdge,
    checkGuides: checkCascadeRoofGuides,
    checkSolid: checkFinishedCascadeRoof,
  },
  connector: {
    definition: {title:"Join the connector and level workspace",labels:["Main slab","Workspace extension"],requirements:["Fill the connector through its eight L tips. Its back edge spans one tier width, its outer sides follow their respective V bearings, and each first tier shares a full edge with its landing.","Fill between the runs at base elevation and thickness. At the rear, continue each exposed outer plate edge from its back L. On a side with a landing, follow the field edge of the landing. Close the corner where these edges meet, clipped to the field. Exclude this join from counted floor area.",cascadeSideLandingRule.requirement]},
    fromTips: slabRule.fromTips,
    extensions: workspaceExtensions,
  },
  slabDepth: {
    definition: rule("Set the slab depths", "Slab thickness", "Apply the selected floor thickness to the connector and both runs. Keep the existing roof thickness."),
    slabs: slabRule,
  },
  terraces: {
    definition: {title:"Trace the angled tiers and perimeter extensions",labels:["Copied guides","Terminal plate edges","Extension guides"],requirements:["Fill each tier from its copied Ls. On the highest and lowest tiers, continue the side rails to the field and place Ls at both contacts and any intervening field corner. Draw the finished perimeter through their tips.","Trace the fork infill, side landing and rear return through ordered base and boundary L tips. Share coincident guides at the same slab level."]},
    fromGuides: tierPlateRule.fromGuides,
    terminalTiers(risingCount: number, total: number) {
      return [
        {index:risingCount-1, end:"rising-end"},
        {index:total-1, end:"descending-end"},
      ] as const;
    },
    extendTerminal: finishTerminalPlate,
    traceExtensions: cascadeExtensionTracer,
  },
  floorArea: {
    definition: {title:"Allocate floor area to the connector and runs",labels:["Base plate retained area","Field coverage before extensions","Finished field coverage"],requirements:[`Give the connector ${100*cascadeConnectorShare.minimum}–${100*cascadeConnectorShare.preferredMaximum}% of the guide-defined connector and tier area. The rising and descending plates share the balance. If necessary, use the smallest connector share found among the tested layouts, up to ${100*cascadeConnectorShare.constrainedMaximum}%.`, "Fit the connector and runs before extending the plates. Auto varies width and run length. A manual width stays exact. " + cascadeFitRule.splitRequirement + " Measure field coverage from the union of the projected footprints, counting each location once. Report summed floor area separately. Include the connector, fork infill, any side landing and finished tiers. Exclude the rear base extension and roof."]},
    coverageRatio: cascadeAutoCoverageRatio,
    measure: measureFloorArea,
  },
  tiers: {
    ...clarify(rule("Step away from the connector", "Occupied plate tiers", `Add one spacing per plate on the positive run and subtract one per plate on the negative run. ${cascadeTierAllocation.requirement}`),
      "Set the top of the base one tier spacing above the lowest slab top for each descending tier. Recompute it after edits that change the descending count."),
    allocation: cascadeTierAllocation,
    baseElevation(lowestSlabTop: number, descendingCount: number, spacing: number) {
      return lowestSlabTop + descendingCount * spacing;
    },
    runs: cascadeRunRule,
    step(run: number, index: number) { return (index + 1) * (run === 0 ? 1 : -1); },
  },
  roofClearance: {
    definition: rule("Maintain roof clearance", "Roof clearance", `Raise the main datum until the lowest slab underside meets the field floor. Leave at least ${roofClearanceRule.minimum} ft above the highest plate.`),
    clearance: roofClearanceRule,
    acceptsStack(steps: OfficePlate[], fieldFloor: number, roofUnderside: number) {
      const highestTop=Math.max(...steps.map(p=>p.zTop));
      const lowestBottom=Math.min(...steps.map(p=>p.zTop-p.thickness));
      return roofClearanceRule.accepts(roofUnderside-highestTop,1e-6) && Math.abs(lowestBottom-fieldFloor)<1e-6;
    },
  },
  separation: {
    definition: {title:"Space the rising and descending runs",labels:["Run alignment","Run separation"],requirements:["Measure the distance between the inner L tips at the fork. The diverging tier runs must meet the selected minimum spacing in plan. The central plate fills the space between them at base elevation."]},
    forkOffset,
    accepts(transverse: number, gap: number, minimum: number, runDistance: number) {
      return transverse > 0 && gap >= minimum - 1e-7 && runDistance >= gap - 1e-7;
    },
  },
  walls: {
    definition: cascadeWallRules.buildBinding,
    readPlate: cascadeWallRules.readPlate,
    sharedSteps: cascadeWallRules.sharedSteps,
    comparePanels: cascadeWallRules.comparePanels,
  },
  wallSeats: {
    definition: cascadeWallRules.seatBinding,
    edgeSeats: cascadeWallRules.edgeSeats,
    splitAtRoofOpenings: cascadeWallRules.splitAtRoofOpenings,
    roofSeatConflict: cascadeWallRules.roofSeatConflict,
    editedJointClip: cascadeWallRules.editedJointClip,
    checkSolid: assertCascadeRoofSeats,
  },
};

function priorDefinition(entry: {definition: RuleDefinition; previousDefinition?: RuleDefinition}) {
  return entry.previousDefinition ?? entry.definition;
}

export const reportRulesV336 = {
  version: "3.36.0",
  letterBindings: Object.values(cascadeLetterRules).map(priorDefinition),
  architectureBindings: Object.values(cascadeArchitectureRules).map(priorDefinition),
};

export const reportRules = {
  letterBindings: Object.values(cascadeLetterRules).map(rule => rule.definition),
  architectureBindings: Object.values(cascadeArchitectureRules).map(rule => rule.definition),
  defaultField: CASCADED_FIELD,
  sourcePolicy: "Two horizontal Vs set the rising and descending rails and their starting points. Corner Ls trace the connector, roof and tiers. Vertical Ls draw the step and edge walls.",
  version: "3.37.0",
};

export function cascadePlanReady(plan: OfficePlan) {
  if (!plan.checks.every(check => check.status === "pass")) return false;
  // Archived grid plans predate the V/L rules and carry their original evidence.
  if (!plan.cascadeHeadings) return true;
  const passed = new Set(plan.checks.map(check => check.label));
  return [...reportRules.letterBindings, ...reportRules.architectureBindings]
    .every(rule => rule.labels.every(label => passed.has(label)));
}
