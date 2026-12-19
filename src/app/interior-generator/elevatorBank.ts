import type { CrossSection, ManifoldToplevel, Vec2 } from "manifold-3d";

type Keep = <T extends {delete(): void}>(value: T) => T;
const clearWidth = 4, clearDepth = 76/12, wall = .5;
const bankWidth = 2*clearWidth + 3*wall, bankDepth = clearDepth + 2*wall;

// Short-face doors open west onto the landing shared with the stair.
export const bankSize = { x: bankDepth, y: bankWidth, landing: 5 };

export function elevatorBank(lib: ManifoldToplevel, center: Vec2, keep: Keep) {
  function rect(x: number, y: number, w: number, d: number) {
    const local = keep(keep(lib.CrossSection.square([w,d])).translate([x,y]));
    return keep(keep(local.rotate(-90)).translate(center));
  }
  const front = -bankDepth/2, left = -bankWidth/2;
  const footprint = rect(left,front,bankWidth,bankDepth);
  const starts = [left+wall, wall/2];
  const wells = starts.map(x=>rect(x,front+wall,clearWidth,clearDepth));
  const opening = keep(wells[0].add(wells[1]));
  const shell = keep(footprint.subtract(opening));
  const portals = starts.map(x=>rect(x,front-.01,3,wall+.02));
  const pockets = starts.map(x=>rect(x+3,front+.02,1,.42));
  const doorCuts = keep(lib.CrossSection.union([...portals,...pockets]));
  // Three one-foot sliding panels stack behind the remaining foot of jamb.
  const panels = starts.flatMap(x=>[0,1,2].map(i=>rect(x+3,front+.04+i*.14,1,.10)));
  const openDoors = keep(lib.CrossSection.union(panels));

  const landing = rect(left,front-bankSize.landing,bankWidth,bankSize.landing);
  return {opening, footprint, shell, doorCuts, openDoors, landing};
}
