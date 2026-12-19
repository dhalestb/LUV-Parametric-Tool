import {
  plateCornerRule, orientationRule, cornerPairRule, columnGuideRule, cutBayGuideRule, cutGuideFitRule,
  tierCopyRule, tierTipRule, wallCornerRule, wallGuideRule, footprintRule, columnGridRule, columnRule, tierPlateRule,
  baseCarvingRule, levelJoinRule, roofClearanceRule, slabRule, stepWallRule, tierPlacementRule,
} from "./folded-undulating-work-surface.rules";

export const reportRules = {
  letterBindings: [
    plateCornerRule, orientationRule, cornerPairRule, columnGuideRule, cutBayGuideRule,
    cutGuideFitRule, tierCopyRule, tierTipRule, wallCornerRule, wallGuideRule,
  ],
  architectureBindings: [
    footprintRule, slabRule, columnGridRule, columnRule, baseCarvingRule,
    tierPlacementRule, roofClearanceRule, tierPlateRule, levelJoinRule, stepWallRule,
  ],
  defaultField: footprintRule.defaultField,
  sourcePolicy: "Corner Ls define the slabs and column grid. Each column uses one L. Each cut bay keeps its main-plate guides and receives four tier copies. Four vertical Ls define each interior step wall.",
  version: "1.28.0",
};
