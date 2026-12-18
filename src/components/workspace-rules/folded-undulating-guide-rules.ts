import { Euler, Matrix4, Vector3, type Box3 } from "three";
import type { IntersectionPlacement } from "../architecturalConnections";
import { getLetterVolumeGeometry } from "../letterGeometry3d";
import { baseCarvingRule, type ScoreUndulatingCrossing } from "./folded-undulating-base-cuts";
import { UNDULATING_GUIDE_CONTROLS, undulatingDimensions } from "./folded-undulating-dimensions";
import { openHallColumnGrid } from "./open-hall-workspace";
import type { OfficeField, OfficePlate, OfficeSlot, OfficeVoid, Pt, UndulatingPlateRole } from "./contracts";

export const GUIDE_CLEARANCE = 0.0001;

export function letterBounds() {
  const geometry = getLetterVolumeGeometry("L", 12);
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return geometry.boundingBox!;
}

export function rotate([x, y]: Pt, degrees: number): Pt {
  const radians = degrees * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  return [x * cos - y * sin, x * sin + y * cos];
}

function outerCornerOffset(guide: Pick<OfficeSlot, "scale" | "rz">): Pt {
  const { min } = letterBounds();
  return rotate([min.x * guide.scale, min.y * guide.scale], guide.rz);
}

export function outerCornerTip(guide: Pick<OfficeSlot, "x" | "y" | "rz" | "scale">): Pt {
  const [dx, dy] = outerCornerOffset(guide);
  return [guide.x + dx, guide.y + dy];
}

export function cornerGuide(position:Pt,z:number,rz:number,scale:number,role:UndulatingPlateRole) {
  const [dx, dy] = outerCornerOffset({ scale, rz });
  const slot: OfficeSlot = {
    x: position[0] - dx, y: position[1] - dy, z, rx: 0, ry: 0, rz, scale, prefer: "L", undulatingPlateRole: role,
  };
  return { slot, tip: [slot.x + dx, slot.y + dy] as Pt };
}

function presetsText(values: readonly number[]) {
  return values.slice(0, -1).join(", ") + " or " + values[values.length - 1];
}

export const plateCornerRule = {
  title: "Anchor the main plate and roof with four Ls each",
  labels: ["Corner L guides"],
  get requirements() { return [`Use four horizontal L guides on each plate. The main plate guide size has ${presetsText(UNDULATING_GUIDE_CONTROLS[0].presets)} ft presets and a custom setting. Roof Ls are fixed at ${this.roofGuideSize} ft. Seat each set halfway through its slab.`]; },
  count: 4,
  roofGuideSize: 6,
  place(corners: Pt[], center: [number, number, number], rotation: number, z: number, size: number, role: "ground" | "roof") {
    return corners.map((corner, index) => {
      const [x, y] = rotate(corner, rotation);
      return cornerGuide([center[0] + x, center[1] + y], z, orientationRule.heading(rotation, index), size, role);
    });
  },
  fitsMain: undulatingMainGuideError,
  accepts(guides: OfficeSlot[], plate: OfficePlate, size: number) {
    return guides.length === this.count && guides.every((guide, i) => {
      const tip = outerCornerTip(guide), corner = plate.polygon[i];
      return guide.prefer === "L" && guide.scale === size && guide.rx === 0 && guide.ry === 0
        && Math.abs(guide.z - (plate.zTop - plate.thickness / 2)) < GUIDE_CLEARANCE
        && Math.hypot(tip[0] - corner[0], tip[1] - corner[1]) < GUIDE_CLEARANCE;
    });
  },
};

export const orientationRule = {
  title: "Orient the plan Ls in quarter turns",
  labels: ["Right-angle orientation"],
  requirements: ["Use the starting heading of the four main-plate Ls when regenerating, even if their order has changed. Snap it to the nearest quarter turn. Turn the four perimeter Ls inward in sequence, with each outer tip on its plate corner."],
  quarterTurn: 90,
  snap(degrees: number) { return Number.isFinite(degrees) ? Math.round(degrees / this.quarterTurn) * this.quarterTurn : 0; },
  heading(rotation: number, index: number) { return rotation + index * this.quarterTurn; },
  savedRotation(source: IntersectionPlacement[]) {
    // Generated headings are stored unwrapped: r, r+90, r+180, r+270.
    const headings = source.filter(g => g.undulatingPlateRole === "ground" && Number.isFinite(g.rz)).map(g => g.rz);
    return headings.length ? Math.min(...headings) : 0;
  },
};

export const cornerPairRule = {
  title: "Pair the nearest main and roof corner tips",
  labels: ["Nearest corner pairs"],
  requirements: ["Match each main-plate L to the nearest roof L in plan. Each pair shares an XY corner and each roof guide belongs to one pair."],
  match(groundGuides: OfficeSlot[], roofGuides: OfficeSlot[]) {
    const cornerDistance = (a: OfficeSlot, b: OfficeSlot) => {
      const [x, y] = outerCornerTip(a), [u, v] = outerCornerTip(b);
      return Math.hypot(x - u, y - v);
    };
    const pairs = groundGuides.map(lower => ({
      lower,
      upper: roofGuides.reduce((nearest, guide) =>
        cornerDistance(guide, lower) < cornerDistance(nearest, lower)
          ? guide : nearest),
    }));
    const paired = new Set(pairs.map(pair => pair.upper)).size === plateCornerRule.count
      && pairs.every(({ lower, upper }) => cornerDistance(lower, upper) < GUIDE_CLEARANCE);
    return { pairs, paired };
  },
};

export const columnGuideRule = {
  title: "Place one column L at every grid point",
  labels: ["Column L guides"],
  get requirements() { return [`Center one L on each grid node, including a center node whenever present. Use the orientation of the nearest paired corner guide. The column L size has ${presetsText(this.presets)} ft presets and a custom setting.`,
    "Seat the column L at the bottom of the field. It stays there when the main plate rises or its cut pattern changes."]; },
  depth: 0.45,
  defaultSize: 2,
  minimumSize: 0.1,
  presets: [1, 2, 3] as const,
  nearest(x: number, y: number, pairs: { lower: OfficeSlot; upper: OfficeSlot }[]) {
    return pairs.reduce((nearest, pair) => Math.hypot(pair.upper.x - x, pair.upper.y - y)
      < Math.hypot(nearest.upper.x - x, nearest.upper.y - y) ? pair : nearest);
  },
  place(x: number, y: number, bottom: number, heading: number, size: number): OfficeSlot {
    return { x, y, z: bottom + this.depth / 2, rx: 0, ry: 0, rz: heading,
      scale: size, prefer: "L", undulatingPlateRole: "column" };
  },
  sizeError: undulatingColumnSizeError,
};

export const cutBayGuideRule = {
  title: "Mark the seeded cut bays with four corner Ls",
  labels: ["Grid cut L guides"],
  requirements: ["Use the study seed to select cut bays. Keep a separate group of four corner tips for each selected bay, including bays that share an opening.",
    "Extend a perimeter bay to the field plate boundary and a corner bay to both adjoining boundaries. On a one-bay grid, mark a single edge notch between the column footings."],
  mark: baseCarvings,
};

export const cutGuideFitRule = {
  title: "Fit and reuse cut Ls on the main plate",
  labels: ["Cut guide fit"],
  requirements: ["Point each cut L inward along its bay edges. Limit its size to the main guide setting or one third of the shorter bay side, whichever is smaller.",
    "Reuse a main-plate corner guide when its position, orientation and size match the cut guide. Keep the original group at the main slab elevation."],
  fit(size: number, shortEdge: number) { return Math.min(size, shortEdge / 3); },
  reusable(slot: OfficeSlot, baseGuides: OfficeSlot[]) {
    return baseGuides.findIndex(other => Math.hypot(slot.x-other.x, slot.y-other.y, slot.z-other.z) < GUIDE_CLEARANCE
      && Math.abs(slot.scale - other.scale) < GUIDE_CLEARANCE
      && Math.abs(Math.sin((slot.rz - other.rz) * Math.PI / 360)) < 1e-8);
  },
};

export const tierCopyRule = {
  title: "Copy each cut group to its assigned tier",
  labels: ["Offset plate L guides"],
  requirements: ["Give every selected bay four separate tier copies. Keep the original guides on the main plate and seat the copies halfway through their assigned slab, retaining each source L’s orientation."],
  copy(guideGroups: number[][], slots: OfficeSlot[], ground: OfficePlate, lift: number,
    assignedTiers: number[], offset: number, offsetSize: number) {
    return guideGroups.map((group, index) => {
      const z = ground.zTop + lift + assignedTiers[index] * offset - ground.thickness / 2;
      const tips = group.map(i => outerCornerTip(slots[i]));
      const edges = tips.map(([x, y], i) => Math.hypot(x - tips[(i + 1) % tips.length][0], y - tips[(i + 1) % tips.length][1]));
      const size = tierTipRule.fit(offsetSize, Math.min(...edges));
      return group.map((guideIndex, i) => {
        slots.push(cornerGuide(tips[i], z, slots[guideIndex].rz, size, "offset").slot);
        return slots.length - 1;
      });
    });
  },
};

export const tierTipRule = {
  title: "Align copied L tips to finished plate corners",
  labels: ["Registered tier L tips"],
  get requirements() { return ["For each copy, choose the nearest convex corner of its finished bay outline with the same heading. Place its outer tip there.",
    `Use the independent ${presetsText(UNDULATING_GUIDE_CONTROLS[1].presets)} ft tier L preset or a custom size. Cap each guide at one third of the shorter original bay side and one third of its shorter adjoining finished edge.`]; },
  edgeLimit(shortEdge: number) { return shortEdge / 3; },
  fit(size: number, shortEdge: number) { return Math.min(size, this.edgeLimit(shortEdge)); },
  align: alignOffsetGuides,
};

export const wallCornerRule = {
  title: "Set four vertical Ls between each pair of stepped plates",
  labels: ["Interior wall L guides"],
  requirements: ["Set two wall L tips at the midpoint of the lower slab thickness and two at the midpoint of the higher slab thickness. Place one at each end of the shared span, in the vertical plane through the wall center."],
  count: 4,
  midplane(plate: OfficePlate) { return plate.zTop - plate.thickness / 2; },
  endpoints(start: number, end: number, bottom: number, top: number, corner: number, reverse: boolean) {
    const atStart = corner === 0 || corner === 3;
    return { u: atStart !== reverse ? start : end, z: corner < 2 ? bottom : top };
  },
};

export const wallGuideRule = {
  title: "Orient and size wall Ls within the panel",
  labels: ["Wall guide fit"],
  get requirements() { return [`Orient the guide plane toward the lower floor and point both arms into the panel at each corner. Use the independent ${presetsText(UNDULATING_GUIDE_CONTROLS[2].presets)} ft wall L preset or a custom size.`,
    "Reduce the guide size to fit the panel span and rise. Limit the letter extrusion depth to the available wall thickness."]; },
  reversed(axis: number, lowerOnNearSide: boolean) { return lowerOnNearSide !== (axis === 0); },
  size(target: number, span: number, rise: number, extent: Vector3) {
    return Math.min(target, Math.min(span, rise) / (2 * Math.max(extent.x, extent.y)));
  },
  rotation(axis: number, reverse: boolean, corner: number) {
    return this.rotationAtHeading(axis * 90 + (reverse ? 180 : 0), corner);
  },
  rotationAtHeading(heading: number, corner: number) {
    const frame = new Matrix4().makeRotationZ(heading * Math.PI / 180)
      .multiply(new Matrix4().makeRotationX(Math.PI / 2))
      .multiply(new Matrix4().makeRotationZ(corner * Math.PI / 2));
    return new Euler().setFromRotationMatrix(frame, "XYZ");
  },
  depthScale(depth: number, size: number, extent: Vector3) { return Math.min(1, depth / (size * extent.z)); },
  validate: wallGuideFit,
};

export const footprintRule = {
  title: "Fit the square footprint inside the field",
  labels: ["Field envelope"],
  requirements: ["Center a square on the shorter XY field dimension. Keep the assembled form between the field floor and ceiling at the selected width, depth and height."],
  defaultField: { width: 60, depth: 60, height: 20 },
  halfSide(field: Pick<OfficeField, "width" | "depth">) { return Math.min(field.width, field.depth) / 2 - GUIDE_CLEARANCE; },
  corners(h: number): Pt[] { return [[-h, -h], [h, -h], [h, h], [-h, h]]; },
};

export const columnGridRule = {
  title: "Fit equal column bays in X and Y",
  labels: ["Column grid"],
  get requirements() { return [`Use the selected ${presetsText(this.presets)} ft spacing or a custom pitch. Reserve the full column footprint and center as many whole bays as fit. When a whole module cannot fit, use one equal bay per axis across the available span.`,
    "Leave room between opposing column footings for the cut guides and the floor opening."]; },
  presets: [12, 15, 20] as const,
  defaultSpacing: 15,
  minimumSpacing: 1,
  footingClearance: 0.05,
  layout(plateSide: number, halfFooting: number, spacing: number) {
    const centerSpan = plateSide - 2 * halfFooting;
    return openHallColumnGrid(centerSpan, centerSpan, spacing, false);
  },
  spacingError: undulatingColumnGridError,
};

export const columnRule = {
  title: "Extrude each column from the field floor into the roof",
  labels: ["Columns reach the roof"],
  requirements: ["Fill the rectangular outer envelope of each single column L. Extrude from the bottom of the field to the roof midplane. Retain every column through the carved and displaced bays."],
  filledProfile(halfWidth: number, halfDepth: number): Pt[] {
    return [[-halfWidth, -halfDepth], [halfWidth, -halfDepth], [halfWidth, halfDepth], [-halfWidth, halfDepth]];
  },
  extrude(guide: OfficeSlot, profile: Pt[], bottom: number, roofGuide: OfficeSlot, index: number): OfficePlate {
    const polygon = profile.map(([lx, ly]): Pt => {
      const [dx, dy] = rotate([lx * guide.scale, ly * guide.scale], guide.rz);
      return [guide.x + dx, guide.y + dy];
    });
    return { id: `grid-column-${index + 1}`, role: "column", polygon, zTop: roofGuide.z,
      thickness: roofGuide.z - bottom, columnReceivers: ["ground", "roof"] };
  },
  reaches(column: OfficePlate, bottom: number, roof: OfficePlate) {
    return Math.abs(column.zTop - column.thickness - bottom) < GUIDE_CLEARANCE
      && Math.abs(column.zTop - (roof.zTop - roof.thickness / 2)) < GUIDE_CLEARANCE;
  },
};

export const tierPlateRule = {
  title: "Fill each registered cut-bay outline at its tier",
  labels: ["Undulating cut-bay plates"],
  requirements: ["Start each tier plate at the four copied L tips. Apply shared-grid joins and stepped wall faces to finish its outline, including extra corners, edge returns and inner loops. Align the four copies to matching finished corners. Apply the main slab thickness at the assigned elevation."],
  fromGuides(offsetGuideGroups: number[][], slots: OfficeSlot[], ground: OfficePlate): OfficePlate[] {
    return offsetGuideGroups.map((group, index) => ({
      id: `undulating-cut-plate-${index + 1}`,
      role: "working",
      polygon: group.map(guideIndex => outerCornerTip(slots[guideIndex])),
      zTop: slots[group[0]].z + ground.thickness / 2,
      thickness: ground.thickness,
    }));
  },
  accepts(plate: OfficePlate, ground: OfficePlate) {
    return plate.thickness === ground.thickness && plate.polygon.length >= 4
      && (plate.undulatingAdditionalLoops ?? []).every(loop => loop.length >= 4);
  },
};

function undulatingMainGuideError(field: Pick<OfficeField, "width" | "depth">, size: number) {
  const { min, max } = letterBounds();
  const limit = footprintRule.halfSide(field) / Math.max(max.x - min.x, max.y - min.y);
  if (size > limit) return `Use a main plate corner L of ${Math.floor(limit * 100) / 100} ft or less for this field.`;
}

function undulatingColumnSizeError(field: Pick<OfficeField, "width" | "depth">, size: number = columnGuideRule.defaultSize) {
  if (!Number.isFinite(size) || size < columnGuideRule.minimumSize) {
    return `Enter a column L size of at least ${columnGuideRule.minimumSize} ft.`;
  }
  const { min, max } = letterBounds();
  const span = Math.max(max.x - min.x, max.y - min.y);
  const largest = Math.floor((Math.min(field.width, field.depth) / 2 - 2 * GUIDE_CLEARANCE) / span * 100) / 100;
  if (size > largest) return `Use a column L size of ${largest} ft or less so the columns stay separate on this plate.`;
}

function undulatingColumnGridError(
  size: number = columnGuideRule.defaultSize,
  spacing: number = columnGridRule.defaultSpacing,
  field?: Pick<OfficeField, "width" | "depth">,
) {
  const { min, max } = letterBounds();
  const footprint = size * Math.max(max.x - min.x, max.y - min.y);
  const minimum = Math.max(columnGridRule.minimumSpacing,
    Math.ceil((footprint + 2 * columnGridRule.footingClearance + 0.05 + GUIDE_CLEARANCE) * 100) / 100);
  if (!Number.isFinite(spacing) || spacing < minimum) {
    return `Use a column grid spacing of at least ${minimum} ft to leave room for a cut between these L footings.`;
  }
  if(field){
    const half=footprintRule.halfSide(field);
    const span=2*half-footprint;
    if(span+1e-9<2*spacing){
      const pitch=Math.min(span,spacing);
      const notch=baseCarvingRule.plan({nCols:2,nRows:2,spacingX:pitch,spacingY:pitch},half,footprint/2+columnGridRule.footingClearance);
      if(notch.removed < baseCarvingRule.removalBudget(4 * half * half).minRemoval){
        return `This one-bay grid cannot fit an edge notch large enough to retain ${baseCarvingRule.retainedPercentRange}% of the main slab. Use a smaller column L or change the spacing.`;
      }
    }
  }
}

/** Move only the tier copies onto finished corners with the same inward L orientation. */
function alignOffsetGuides(plate: OfficePlate, group: number[], slots: OfficeSlot[]) {
  const corners = [plate.polygon, ...(plate.undulatingAdditionalLoops ?? [])].flatMap(loop =>
    loop.flatMap((p, i) => {
      const prev = loop[(i + loop.length - 1) % loop.length], next = loop[(i + 1) % loop.length];
      const dx = next[0] - p[0], dy = next[1] - p[1];
      const px = p[0] - prev[0], py = p[1] - prev[1];
      if (px * dy - py * dx <= 0) return [];
      return [{ p, heading: Math.atan2(dy, dx), fit: tierTipRule.edgeLimit(Math.min(Math.hypot(dx, dy), Math.hypot(px, py))) }];
    }));
  let aligned = 0;
  for (const index of group) {
    const guide = slots[index], origin = outerCornerTip(guide);
    const candidates = corners.filter(c => Math.cos(c.heading - guide.rz * Math.PI / 180) > 0.99999);
    const distance = (p: Pt) => Math.hypot(p[0] - origin[0], p[1] - origin[1]);
    const corner = candidates.reduce((best, c) => distance(c.p) < distance(best.p) ? c : best);
    slots[index] = cornerGuide(corner.p, guide.z, guide.rz, Math.min(guide.scale, corner.fit), "offset").slot;
    const fitted = slots[index], tip = outerCornerTip(fitted);
    if (Math.hypot(tip[0] - corner.p[0], tip[1] - corner.p[1]) < GUIDE_CLEARANCE
      && fitted.scale > 0 && fitted.scale <= corner.fit + GUIDE_CLEARANCE) aligned++;
  }
  return aligned;
}

function baseCarvings(
  grid: ReturnType<typeof openHallColumnGrid>, half: number, footing: number,
  center: Pt, rotation: number, z: number, slots: OfficeSlot[], columns: OfficePlate[], field: OfficeField,
  score?: ScoreUndulatingCrossing,
) {
  const circulation = field.undulatingPreserveCirculation ? {
    columns: columns.map(column => {
      const points = column.polygon.map(([x, y]) => rotate([x - center[0], y - center[1]], -rotation));
      return {
        min: [Math.min(...points.map(([x]) => x)), Math.min(...points.map(([, y]) => y))] as Pt,
        max: [Math.max(...points.map(([x]) => x)), Math.max(...points.map(([, y]) => y))] as Pt,
      };
    }),
    score,
  } : undefined;
  const cuts=baseCarvingRule.plan(grid,half,footing,field.undulatingCutSeed,circulation,
    (field.undulatingPositiveTiers ?? 0) + (field.undulatingNegativeTiers ?? 0));
  return markCutGuides(cuts, [half, half], center, rotation, z, slots, field);
}

export function markCutGuides(
  cuts: ReturnType<typeof baseCarvingRule.plan>, halves: Pt, center: Pt, rotation: number, z: number,
  slots: OfficeSlot[], field: OfficeField, outlineFromTips?: (bays: Pt[][]) => Pt[][],
) {
  const baseGuides=slots.filter(slot=>slot.undulatingPlateRole==="ground");
  const worldPoint=(point:Pt):Pt=>{
    const [x,y]=rotate(point,rotation);
    return [center[0]+x,center[1]+y];
  };
  const mainSize = undulatingDimensions(field.undulatingDimensions).mainGuideSize;
  const guideGroups=cuts.guideBays.map(bay=>{
    const side=(i:number)=>Math.hypot(bay[i+1][0]-bay[i][0],bay[i+1][1]-bay[i][1]);
    const size=cutGuideFitRule.fit(mainSize, Math.min(side(0), side(1)));
    return bay.map((point,index)=>{
      const next=bay[(index+1)%bay.length];
      const heading=Math.atan2(next[1]-point[1],next[0]-point[0])*180/Math.PI;
      const slot=cornerGuide(worldPoint(point),z,rotation+heading,size,"cut").slot;
      const shared=cutGuideFitRule.reusable(slot, baseGuides);
      if(shared>=0)return shared;
      slots.push(slot);
      return slots.length-1;
    });
  });
  const outlines = outlineFromTips
    ? outlineFromTips(guideGroups.map(group => group.map(i => outerCornerTip(slots[i]))))
    : cuts.outlines.map(outline => outline.map(worldPoint));
  const voids:OfficeVoid[]=outlines.map((outline,i)=>({
    id:`base-l-cut-${i+1}`,polygon:outline,cut:true,roles:["ground"],plateIds:["ground"],
  }));
  const original=4*halves[0]*halves[1];
  const openings=cuts.outlines.filter(outline=>outline.reduce((area,[x,y],i)=>{
    const [nextX,nextY]=outline[(i+1)%outline.length];
    return area+x*nextY-y*nextX;
  },0)>0);
  const edgeCuts=openings.filter(outline=>outline.some(point=>point.some((value,axis)=>Math.abs(Math.abs(value)-halves[axis])<GUIDE_CLEARANCE))).length;
  return {voids,guideGroups,original,retained:original-cuts.removed,
    edgeCuts,openings:openings.length,untrimmed:cuts.untrimmed??0,circulation:cuts.circulation};
}

/** Check the orientation and fitted envelope of the actual four vertical letters. */
function wallGuideFit(wall: OfficePlate, slots: OfficeSlot[], letter: Box3, target: number) {
  const { guides, outward } = wall.undulatingWall!;
  const axis = outward![0] ? 1 : 0, normal = 1 - axis;
  const us = wall.polygon.map(p => p[axis]), u0 = Math.min(...us), u1 = Math.max(...us);
  const zs = [wall.zTop - wall.thickness, wall.zTop];
  const ns = wall.polygon.map(p => p[normal]), n0 = Math.min(...ns), n1 = Math.max(...ns);
  const tol = 1e-6, radians = Math.PI / 180;
  const corners = new Set<string>();
  let fit = true;
  for (const i of guides) {
    const g = slots[i];
    const rotation = new Euler(g.rx * radians, g.ry * radians, g.rz * radians, "XYZ");
    const transform = (x: number, y: number) => new Vector3(x * g.scale, y * g.scale, 0)
      .applyEuler(rotation).add(new Vector3(g.x, g.y, g.z));
    const tip = transform(letter.min.x, letter.min.y);
    const u = tip.getComponent(axis);
    const end = [u0, u1].findIndex(v => Math.abs(u - v) < tol);
    const level = zs.findIndex(v => Math.abs(tip.z - v) < tol);
    if (end >= 0 && level >= 0 && Math.abs(tip.getComponent(normal) - (n0 + n1) / 2) < tol)
      corners.add(end + "/" + level);
    const direction = new Vector3(0, 0, 1).applyEuler(rotation);
    const otherTip = transform(letter.max.x, letter.max.y);
    fit &&= g.prefer === "L" && g.undulatingPlateRole === "wall" && g.scale > 0 && g.scale <= target + tol
      && direction.getComponent(normal) * outward![normal] > 1 - tol
      && otherTip.getComponent(axis) >= u0 - tol && otherTip.getComponent(axis) <= u1 + tol
      && otherTip.z >= zs[0] - tol && otherTip.z <= zs[1] + tol
      && (letter.max.z - letter.min.z) * g.scale * (g.scaleZ ?? 1) <= n1 - n0 + tol;
  }
  return { corners: guides.length === 4 && corners.size === 4, fit };
}
