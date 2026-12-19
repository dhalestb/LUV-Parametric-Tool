import type { CrossSection, Manifold, ManifoldToplevel, Vec2 } from "manifold-3d";
import { fitRectangle, type Rect } from "./roomLayout";

type Keep = <T extends { delete(): void }>(value: T) => T;
const flightWidth = 4.5;
const divider = 0.5;
const wall = 0.5;
const landing = 5;
const tread = 11 / 12;
const thickness = 0.75;
const clearWidth = 2 * flightWidth + divider;

function risersPerFlight(rise: number) {
  return Math.ceil(rise / (2 * 7 / 12));
}

export function stairSize(floors: number[]) {
  const longestRun = Math.max(...floors.slice(1).map((z, i) => (risersPerFlight(z - floors[i]) - 1) * tread));
  return {length: 2 * landing + longestRun + 2 * wall, width: clearWidth + 2 * wall, approach: landing};
}

export function fitExitStair(lib: ManifoldToplevel, sharedPlan: CrossSection, floors: number[], top: number, keep: Keep, eastEntry = false, reserved?: Rect) {
  const flights = floors.slice(1).map((upper, index) => {
    const rise = upper - floors[index];
    const risers = risersPerFlight(rise);
    return { rise, risers, riser: rise / (2 * risers), run: (risers - 1) * tread };
  });
  const headroom = 80 / 12;
  if (flights.some(({ rise, riser }) => rise < headroom + thickness + 0.25 || riser < 4 / 12) ||
      top - floors[floors.length - 1] < Math.max(headroom, 7)) return;
  // Check the overhead flights wherever the stair profile changes.
  for (let i = 1; i < flights.length; i++) {
    const lower = flights[i - 1], upper = flights[i];
    const distance = Math.abs(lower.run - upper.run);
    if (lower.rise - thickness - Math.abs(lower.rise - upper.rise) - distance * (7 / 11) < headroom) return;
  }
  const rear = landing + Math.max(...flights.map(flight => flight.run)) + landing;
  const length = rear + 2 * wall;
  const width = clearWidth + 2 * wall;
  const fits = (x: number, y: number) => x >= length + landing && y >= width;
  const rect = reserved ?? fitRectangle(sharedPlan, (x, y) => fits(x, y) || (!eastEntry && fits(y, x)));
  if (!rect) return;
  const turned = !eastEntry && !fits(rect.x1 - rect.x0, rect.y1 - rect.y0);
  const sign = eastEntry ? -1 : 1;
  const origin: Vec2 = turned
    ? [(rect.x0 + rect.x1 + clearWidth) / 2, (rect.y0 + rect.y1 - rear + landing) / 2]
    : [(rect.x0 + rect.x1 - sign*(rear - landing)) / 2, (rect.y0 + rect.y1 - sign*clearWidth) / 2];

  function footprint(x: number, y: number, dx: number, dy: number) {
    const rect = keep(lib.CrossSection.square([dx, dy]));
    const moved = keep(rect.translate([x, y]));
    const oriented = eastEntry ? keep(moved.rotate(180)) : turned ? keep(moved.rotate(90)) : moved;
    return keep(oriented.translate(origin));
  }
  function box(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
    return keep(keep(footprint(x, y, dx, dy).extrude(dz)).translate([0, 0, z]));
  }
  const outer = footprint(-wall, -wall, length, width);
  const approach = footprint(-wall - landing, -wall, length + landing, width);
  const covered = keep(sharedPlan.intersect(approach));
  if (approach.area() - covered.area() > 1e-4) return;
  const shaft = footprint(0, 0, rear, clearWidth);
  const opening = footprint(landing, 0, rear - landing, clearWidth);
  const shell = keep(outer.subtract(shaft));
  const wallBase = floors[0];
  let enclosure = keep(keep(shell.extrude(top - wallBase)).translate([0, 0, wallBase]));
  const entry = footprint(-wall - .01, (flightWidth - 3) / 2, wall + .02, 3);
  for (const z of floors) {
    const cutter = keep(keep(entry.extrude(7)).translate([0, 0, z]));
    enclosure = keep(enclosure.subtract(cutter));
  }
  const stairs: Manifold[] = [];
  for (const [index, flight] of flights.entries()) {
    const base = floors[index];
    for (let step = 0; step < flight.risers - 1; step++) {
      const x = landing + step * tread;
      const treadTop = base + (step + 1) * flight.riser;
      const treadBottom = Math.max(wallBase, treadTop - thickness);
      stairs.push(box(x, 0, treadBottom, tread, flightWidth, treadTop - treadBottom));
      stairs.push(box(x, flightWidth + divider, floors[index + 1] - (step + 1) * flight.riser - thickness, tread, flightWidth, thickness));
    }
    stairs.push(box(landing + flight.run, 0, base + flight.rise / 2 - thickness, rear - landing - flight.run, clearWidth, thickness));
  }
  return { opening, enclosure, stairs, turned, section: turned ? origin[0] - flightWidth / 2 : origin[1] + sign*flightWidth / 2 };
}
