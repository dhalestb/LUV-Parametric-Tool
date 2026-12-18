import { Euler, Vector3, type Box3 } from "three";
import { wallCornerRule, wallGuideRule } from "./folded-undulating-guide-rules";
import type { OfficePlate, OfficeSlot, OfficeVoid, Pt } from "./contracts";
import { levelJoinRule, stepWallRule } from "./folded-undulating-work-surface.rules";

const planPoint = (axis: 0 | 1, u: number, n: number): Pt => axis === 0 ? [u, n] : [n, u];

/** As in Open Hall, place four inward Ls in elevation and fill between their exterior tips. */
export function planUndulatingTierWalls(ground: OfficePlate, cuts: OfficeVoid[], offsets: OfficePlate[],
  slots: OfficeSlot[], letter: Box3, maxGuideSize: number, maxGap: number, wallThickness: number) {
  if (!offsets.length) return { walls: [], flushPanels: 0, joins: { pairs: 0, length: 0, missedLength: 0 } };
  const columns = slots.filter(slot => slot.undulatingPlateRole === "column");
  const columnLines = [columns.map(c => c.x), columns.map(c => c.y)];
  const outlines = offsets.map(plate => plate.polygon);
  const grid = levelJoinRule.register(ground, cuts, offsets, columnLines, maxGap);
  const joins = levelJoinRule.measure(grid, outlines, offsets, columnLines, maxGap);
  let flushPanels = 0;
  const walls = stepWallRule.seams(grid, [ground, ...offsets], wallThickness).map((seam, index): OfficePlate => {
    const { axis, start, end, near, far, lower, upper } = seam;
    const bottom = wallCornerRule.midplane(lower), top = wallCornerRule.midplane(upper);
    const face = (near + far) / 2, depth = far - near;
    // Face the Ls toward the lower floor and keep their arms pointing into the panel.
    const reverse = wallGuideRule.reversed(axis, seam.lowerOnNearSide);
    const extent = letter.getSize(new Vector3());
    const size = wallGuideRule.size(maxGuideSize, end - start, top - bottom, extent);
    const tips: Vector3[] = [];
    const guides: number[] = [];
    for (let corner = 0; corner < wallCornerRule.count; corner++) {
      const euler = wallGuideRule.rotation(axis, reverse, corner);
      const { u, z } = wallCornerRule.endpoints(start, end, bottom, top, corner, reverse);
      const [x, y] = planPoint(axis, u, face);
      const outer = new Vector3(letter.min.x * size, letter.min.y * size, 0);
      const origin = new Vector3(x, y, z).sub(outer.clone().applyEuler(euler));
      const degrees = 180 / Math.PI;
      const slot: OfficeSlot = { x: origin.x, y: origin.y, z: origin.z, rx: euler.x * degrees,
        ry: euler.y * degrees, rz: euler.z * degrees, scale: size, scaleZ: wallGuideRule.depthScale(depth, size, extent), prefer: "L", undulatingPlateRole: "wall" };
      guides.push(slots.length);
      slots.push(slot);
      tips.push(outer.applyEuler(new Euler(slot.rx / degrees, slot.ry / degrees, slot.rz / degrees))
        .add(new Vector3(slot.x, slot.y, slot.z)));
    }
    const ends = tips.map(tip => tip.getComponent(axis));
    const center = tips.reduce((sum, tip) => sum + tip.getComponent(1 - axis), 0) / tips.length;
    const lo = Math.min(...ends), hi = Math.max(...ends);
    const zTop = Math.max(...tips.map(tip => tip.z));
    // The shared boundary comes from the two receiving floor footprints. Compare it
    // with the exposed face reconstructed from the four independent guide tips.
    if (stepWallRule.fitsFace(seam, center, depth, lo, hi, wallThickness)) flushPanels++;
    return { id: `undulating-tier-wall-${index + 1}`, role: "wall", zTop,
      thickness: zTop - Math.min(...tips.map(tip => tip.z)),
      polygon: [planPoint(axis, lo, center - depth / 2), planPoint(axis, hi, center - depth / 2),
        planPoint(axis, hi, center + depth / 2), planPoint(axis, lo, center + depth / 2)],
      undulatingWall: { guides, receivers: [lower.id, upper.id], outward: planPoint(axis, 0, seam.lowerOnNearSide ? -1 : 1) } };
  });
  return { walls, flushPanels, joins };
}
