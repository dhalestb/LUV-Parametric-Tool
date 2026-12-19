// Data contracts only: no architectural rules or defaults.
import type { Letter } from "../letterTypes";
export type Pt = [number, number];
export type VoidEdgeGuideReference = { x:number; y:number; rz:number; endInset?:number; editHeight?:number };
export type CascadeRunGuide = { run: "rising" | "descending"; layout: string; seed: number };
/** Last generated values used to distinguish direct edits from changes to a parent plate. */
export type CascadeGuideReference = {
  z:number; foot?:Pt; scaleZ?:number; size?:number;
  savedSlot?:number; legacyPose?:string;
  rotation?:[number,number,number];
  pose?:{x:number;y:number;rx:number;ry:number;rz:number;scale:number;scaleZ:number};
};
export type CascadeExtensionGuide = { key: string; contact: Pt };
/** Saved wall tip and horizontal adjustment in the receiving edge's local axes. */
export type CascadeWallGuide = { key: string; corner: number; face?: "pocket"; tip: [number,number,number]; heading: number; offset: Pt };
/** Last synchronized tip and its displacement from the fitted layout in rail coordinates. */
export type CascadeCornerGuide = { key: string; tip: Pt; offset: Pt; heading: number };
export type VoidEdgeWallGuide = { size: number; direction: "inward" | "outward" };
export type UndulatingPlateRole = "ground" | "roof" | "cut" | "column" | "offset" | "wall" | "extension";

export type MezzanineWrapFaces = 2 | 3 | 4;

export type OpenHallCorner = "SW" | "SE" | "NE" | "NW";

export type OpenHallGuideRole = "column" | "floor" | "mezzanine" | "wall" | "roof";

export type OpenHallGuideCandidate = {
  p: Pt;
  z: number;
  scale: number;
  role: OpenHallGuideRole;
  rx: number;
  ry: number;
  rz: number;
};

export type OfficeField = {
  cascadePlatformWidth?: number;
  cascadeBaseAngle?: "auto" | number;
  cascadeMinimumGap?: number;
  cascadeHeadings?: { positive: number; negative: number };
  undulatingDimensions?: Partial<import("./folded-undulating-dimensions").UndulatingDimensions>;
  undulatingColumnSize?: number;
  undulatingColumnGridSpacing?: number;
  undulatingCutSeed?: number;
  undulatingPreserveCirculation?: boolean;
  undulatingPlateOffset?: number;
  undulatingPositiveTiers?: number;
  undulatingNegativeTiers?: number;
  voidEdgeRotation?: number;
  voidEdgeSourceHeight?: number;
  voidEdgeOuterWallThickness?: number;
  voidEdgeWallGuide?: VoidEdgeWallGuide;
  voidEdgeColumnSize?: number;
  voidEdgeCore?: {topSize:number;sideSize:number;wallThickness?:number;slabThickness?:number};
  flatPlate?: { columnSpacing?: number; wallThickness?: number; slabThickness?: number; columnSize?: number; floorMezzGuideSize?: number; wallGuideSize?: number };
  width: number;
  depth: number;
  height: number;
  mezzanineFaces?: MezzanineWrapFaces;
  preferredFeet?: number;
  /** Open Hall: retained for request preference; walls are always generated for viewer toggle. */
  perimeterWalls?: boolean;
  wallThickness?: number;
  slabThickness?: number;
  columnSize?: number;
  /** Open Hall: equal XY column grid module (ft); presets 15 / 20 / 25. */
  columnGridSpacing?: number;
  floorMezzGuideSize?: number;
  wallGuideSize?: number;
  roofGuideSize?: number;
  roofSizing?: "fixed" | "pillar";
  roofInset?: number;
};

export type OfficeCheck = { label: string; status: "pass" | "fail" | "unverified"; detail: string };

export type OfficePlate = {
  id: string;
  polygon: Pt[];
  /** Finished upper surface, feet. */
  zTop: number;
  thickness: number;
  role: "ground" | "mezzanine" | "roof" | "working" | "terrace" | "support" | "wall" | "column";
  columnReceivers?: [lower: string, upper: string];
  /** A tier wall spans four vertical L tips between two finished floor plates. */
  undulatingWall?: { guides: number[]; receivers: [string, string]; outward?: Pt };
  /** A Cascaded edge panel seats in one slab and drops to a reference elevation. */
  cascadeEdgeWall?: { guides: number[]; receiver: string; datum: "base" | "field-floor" | "terrace";
    lowerReceiver?: string; pocketGuides?: number[];
    upperReceiver?: "roof";
    /** Earlier saved plans extruded the exposed base below the rising wall guides. */
    floorReturn?: {bottom:number; polygons:Pt[][]} };
  /** Any additional boundary loops of a registered Undulating tier, including holes. */
  undulatingAdditionalLoops?: Pt[][];
  /** Corresponding upper profile and depths seated in the receiving slabs. */
  loft?: {
    upperPolygon: Pt[];
    lowerSeat: number;
    upperSeat?: number;
    wallThickness?: number;
    receiverIds?: [string, string];
    verticalBow?: { axis: Pt; offsets: number[] };
  };
};

export type OfficeVoid = {
  id: string;
  polygon: Pt[];
  cut: boolean;
  /** Ordered roof Ls that trace a projected Cascaded run cut. */
  guideIndices?: number[];
  /** When set, only those plate roles are punched (skylights punch roof only). */
  roles?: OfficePlate["role"][];
  /** When set, the cut is limited to these specific plan elements. */
  plateIds?: OfficePlate["id"][];
};

export type OfficeLink = {
  id: string;
  from: Pt;
  to: Pt;
  z0: number;
  z1: number;
  width: number;
  thickness: number;
};

export type OfficeSlot = {
  cascadeWallGuide?: CascadeWallGuide;
  cascadeExtension?: CascadeExtensionGuide;
  cascadeCorner?: CascadeCornerGuide;
  cascadeRunGuide?: CascadeRunGuide;
  x: number; y: number; z: number;
  rx: number; ry: number; rz: number;
  scale: number;
  prefer: Letter;
  /** Open Hall guide group for letter-driven generation. */
  openHallRole?: OpenHallGuideRole;
  undulatingPlateRole?: UndulatingPlateRole;
  /** Local extrusion scale for wall letters seated in a thin panel. */
  scaleZ?: number;
};

export type OfficePlan = {
  /** Ordered L slot indices tracing each finished Cascaded extension, keyed by plate ID. */
  cascadeExtensionLoops?: Record<string,number[]>;
  cascadeFit?: {coverage:number; shortestTier:number; gap:number; extensionArea?:number; terminalExtensionArea?:number; totalCoverage?:number};
  /** Finished transverse width of the Cascaded base's back edge, in feet. */
  cascadeBaseEndWidth?: number;
  cascadeGuideWarnings?:string[];
  cascadeBaseAngle?: number;
  cascadeHeadings?: { positive: number; negative: number };
  /** Four source guide indices per Undulating cut bay, with shared corners able to reuse a guide. */
  undulatingCutGuideGroups?: number[][];
  /** Four copied guide indices per cut bay, at the elevation of its offset plate. */
  undulatingOffsetGuideGroups?: number[][];
  /** Original selection index for every generated instance, when filtered or repeated. */
  letterSources?: number[];
  typology: string;
  rotation: number;
  plates: OfficePlate[];
  voids: OfficeVoid[];
  links: OfficeLink[];
  checks: OfficeCheck[];
  slots: OfficeSlot[];
  operations: string[];
};
