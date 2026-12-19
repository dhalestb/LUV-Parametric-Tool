import { seededRandom } from "../geometryGenerator";
import type { OfficeField, OfficePlate, Pt } from "./contracts";
import { undulatingDimensions } from "./folded-undulating-dimensions";

// These bindings are also the entries in the architectural rules catalog.
export { baseCarvingRule } from "./folded-undulating-base-cuts";
export { levelJoinRule, stepWallRule } from "./folded-undulating-plate-edges";

export {
  plateCornerRule, orientationRule, cornerPairRule, columnGuideRule, cutBayGuideRule, cutGuideFitRule,
  tierCopyRule, tierTipRule, wallCornerRule, wallGuideRule, footprintRule, columnGridRule, columnRule, tierPlateRule,
} from "./folded-undulating-guide-rules";

export const slabRule = {
  roofThickness: 0.45,
  roofSetback: 0.05,
  levels(bottom: number, ceiling: number, floorThickness: number) {
    return [["ground", bottom + floorThickness, floorThickness],
      ["roof", ceiling - this.roofSetback, this.roofThickness]] as const;
  },
  fromTips(role: "ground" | "roof", points: Pt[], zTop: number, thickness: number): OfficePlate {
    return { id: role, polygon: points, zTop, thickness, role };
  },
  accepts(ground: OfficePlate, roof: OfficePlate, ceiling: number, floorThickness: number) {
    return ground.zTop < roof.zTop - roof.thickness && ground.thickness === floorThickness
      && roof.thickness === this.roofThickness && Math.abs(ceiling - roof.zTop - this.roofSetback) < 1e-6;
  },
  title: "Form the main slab and roof from their corner tips",
  labels: ["Base and roof from corner Ls"],
  get requirements() { return [`Fill the four exterior tips to form each original slab outline. Use the selected floor thickness for the main slab and the tier slabs, with a default of ${undulatingDimensions().floorThickness} ft.`,
    `Keep the solid roof ${this.roofThickness} ft thick, with its top ${this.roofSetback} ft below the field ceiling.`]; },
};

export const tierPlacementRule = {
  spacingPresets: [2, 4, 6] as const,
  get defaultSpacing() { return this.spacingPresets[0]; },
  title: "Assign cut bays to occupied tiers by seed",
  labels: ["Occupied plate tiers"],
  get requirements() { return [`Use ${this.spacingPresets[0]}, ${this.spacingPresets[1]} or ${this.spacingPresets[2]} ft tier spacing or a custom value. Auto fills as many tiers as the cut-bay count and vertical clearance allow, splitting them above and below the main plate. The seed breaks an odd split and assigns bays to tiers.`,
    "Honor manual positive and negative counts. Give each requested tier at least one bay and assign any remaining bays to occupied tiers."]; },
  assign(bayCount: number, field: OfficeField, offset: number, floorThickness: number) {
    const random = seededRandom((field.undulatingCutSeed ?? 0) ^ 0xb5297a4d);
    const capacity = Math.min(bayCount, roofClearanceRule.maximumTiers(field.height, offset, floorThickness));
    const above = field.undulatingPositiveTiers ?? (field.undulatingNegativeTiers === undefined
      ? Math.floor(capacity / 2) + (capacity % 2 && random() < 0.5 ? 1 : 0)
      : capacity - field.undulatingNegativeTiers);
    const below = field.undulatingNegativeTiers ?? capacity - above;
    const tiers = [
      ...Array.from({ length: above }, (_, index) => index + 1),
      ...Array.from({ length: below }, (_, index) => -index - 1),
    ];
    const assignedTiers = [
      ...tiers,
      ...Array.from({ length: bayCount - tiers.length }, () => tiers[Math.floor(random() * tiers.length)]),
    ];
    for (let index = assignedTiers.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [assignedTiers[index], assignedTiers[other]] = [assignedTiers[other], assignedTiers[index]];
    }
    return { above, below, assignedTiers };
  },
  accepts(tiers: number[], assignment: { above: number; below: number; assignedTiers: number[] }, bayCount: number, field: OfficeField) {
    const { above, below, assignedTiers } = assignment;
    return tiers.length === bayCount && new Set(tiers.map(Math.round)).size === above + below
      && (field.undulatingPositiveTiers === undefined || above === field.undulatingPositiveTiers)
      && (field.undulatingNegativeTiers === undefined || below === field.undulatingNegativeTiers)
      && tiers.every((t, i) => Math.abs(t - assignedTiers[i]) < 1e-6
        && Number.isInteger(assignedTiers[i]) && assignedTiers[i] !== 0
        && assignedTiers[i] <= above && assignedTiers[i] >= -below);
  },
};

export const roofClearanceRule = {
  minimum: 9,
  separation: 0.05,
  get title() { return `Lift the lowest slab and preserve ${this.minimum} ft of roof clearance`; },
  labels: ["Tier lift and roof clearance"],
  get requirements() { return [`Lift the main slab and its tiers together by the number of negative tiers times the tier spacing. The lowest slab underside meets the field floor. Keep at least ${this.minimum} ft from the highest floor surface to the roof underside.`]; },
  minimumSpacing(floorThickness: number) { return floorThickness + this.separation; },
  maximumSpacing(height: number, floorThickness: number) {
    return height - floorThickness - slabRule.roofThickness - slabRule.roofSetback - this.minimum;
  },
  maximumTiers(height: number, offset: number, floorThickness: number) {
    return Math.floor((this.maximumSpacing(height, floorThickness) + 1e-8) / offset);
  },
  lift(below: number, spacing: number) { return below * spacing; },
  accepts(clearance: number, tolerance: number) { return clearance >= this.minimum - tolerance; },
};

export function undulatingPlateOffsetError(height: number, offset: number, floorThickness = undulatingDimensions().floorThickness) {
  const maximum = roofClearanceRule.maximumSpacing(height, floorThickness);
  const minimum = roofClearanceRule.minimumSpacing(floorThickness);
  if (minimum > maximum + 1e-8) return `Reduce the floor thickness or raise the field height to fit a separate tier with ${roofClearanceRule.minimum} ft of roof clearance.`;
  if (!Number.isFinite(offset) || offset < minimum - 1e-8 || offset > maximum + 1e-8) {
    return `Use ${Number(minimum.toFixed(3))}–${Number(maximum.toFixed(2))} ft tier spacing to reserve ${roofClearanceRule.minimum} ft of roof clearance.`;
  }
}

export function undulatingTierCountError(height: number, offset: number, above?: number, below?: number, floorThickness = undulatingDimensions().floorThickness) {
  if ([above, below].some(value => value !== undefined && (!Number.isSafeInteger(value) || value < 0))) {
    return "Enter a nonnegative whole number for each tier count, or leave it empty for Auto.";
  }
  if (above === 0 && below === 0) return "Enter at least one tier above or below the main slab.";
  const limit = roofClearanceRule.maximumTiers(height, offset, floorThickness);
  if ((above ?? 0) + (below ?? 0) > limit) {
    return `This field fits up to ${limit} total tiers at ${offset} ft spacing with ${roofClearanceRule.minimum} ft of roof clearance. Reduce the tier counts or spacing, or raise the field height.`;
  }
}
