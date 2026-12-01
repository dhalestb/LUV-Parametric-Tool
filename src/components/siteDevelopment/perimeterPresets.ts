import {polygonArea, polygonBounds, polygonClosed, type Point, type Polygon} from "./geometry";

// Exterior corners traced in the supplied plan image. Bridge the two mouths of
// each circulation spine so each footprint has a single ring and no hole.
export const perimeterPresets = {
  north: {
    name: "Northern perimeter", area: 53000,
    outline: [[56,47],[105,30],[119,36],[135,41],[160,63],[158,84],[155,91],
      [161,97],[169,95],[173,138],[166,171],[164,194],[158,196],[148,190],
      [156,227],[123,206],[106,201],[94,182],[85,179],[43,195],[38,174],
      [33,139],[50,86]],
  },
  south: {
    name: "Southern perimeter", area: 49000,
    outline: [[41,320],[79,335],[94,322],[101,325],[118,311],[148,302],
      [146,324],[157,320],[170,327],[155,358],[154,367],[172,405],[173,420],
      [159,412],[149,416],[143,441],[144,445],[116,454],[104,468],[97,469],
      [86,484],[44,469],[38,441],[47,405],[37,358]],
  },
} satisfies Record<string, {name: string; area: number; outline: Polygon}>;

export type PerimeterPreset = keyof typeof perimeterPresets;

export function placePerimeter(id: PerimeterPreset, [x,z]: Point): Polygon {
  const {outline, area} = perimeterPresets[id];
  const scale = Math.sqrt(area / polygonArea(outline));
  const bounds = polygonBounds(outline);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  return polygonClosed(outline.map(([px,pz]) => [x + (px-cx)*scale, z + (pz-cz)*scale]));
}
