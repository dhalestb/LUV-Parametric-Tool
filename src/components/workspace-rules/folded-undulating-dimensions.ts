export type UndulatingDimensions = {
  mainGuideSize: number;
  offsetGuideSize: number;
  wallGuideSize: number;
  wallThickness: number;
  floorThickness: number;
};

export const UNDULATING_GUIDE_CONTROLS = [
  { key: "mainGuideSize", label: "Main plate corner L size", presets: [3, 6, 9] },
  { key: "offsetGuideSize", label: "Undulating plate corner L size", presets: [2, 4, 6] },
  { key: "wallGuideSize", label: "Interior wall corner L size", presets: [1, 2, 3] },
] as const;

export const UNDULATING_THICKNESS_CONTROLS = [
  { key: "wallThickness", label: "Wall thickness" },
  { key: "floorThickness", label: "Slab thickness" },
] as const;

export function undulatingDimensions(input?: Partial<UndulatingDimensions>): UndulatingDimensions {
  return {
    mainGuideSize: input?.mainGuideSize ?? 6,
    offsetGuideSize: input?.offsetGuideSize ?? 6,
    wallGuideSize: input?.wallGuideSize ?? 2,
    wallThickness: input?.wallThickness ?? 1.5,
    floorThickness: input?.floorThickness ?? 0.75,
  };
}

export function undulatingDimensionError(input?: Partial<UndulatingDimensions>) {
  if (input !== undefined && (!input || typeof input !== "object" || Array.isArray(input))) {
    return "Enter the Undulating guide sizes and thicknesses in feet.";
  }
  for (const { key, label } of [...UNDULATING_GUIDE_CONTROLS, ...UNDULATING_THICKNESS_CONTROLS]) {
    const value = input?.[key];
    if (value !== undefined && (!Number.isFinite(value) || value < 0.05)) return `${label} must be at least 0.05 ft.`;
  }
}
