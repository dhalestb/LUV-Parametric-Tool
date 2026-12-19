import type { ManifoldToplevel, Vec2, Vec3 } from "manifold-3d";
import { meshBounds, planeFromOrientation, sectionTriangles, type Triangle } from "@/components/evaluations/meshSection";

function clipAtHeight(polygon: Vec3[], z: number, above: boolean) {
  const result: Vec3[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const insideA = above ? a[2] >= z : a[2] <= z;
    const insideB = above ? b[2] >= z : b[2] <= z;
    if (insideA) result.push(a);
    if (insideA !== insideB) {
      const t = (z - a[2]) / (b[2] - a[2]);
      result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), z]);
    }
  }
  return result;
}

export function openMeshContours(lib: ManifoldToplevel, triangles: Triangle[]) {
  const bounds = meshBounds(triangles);
  const xy = ([x,y]: Vec3): Vec2 => [x,y];
  function slice(z: number) {
    const cut = sectionTriangles(triangles, planeFromOrientation("plan", [0,0,z]));
    if (cut.pocheReliable) {
      return new lib.CrossSection(cut.closedLoops.map(loop => loop.map(xy)), "EvenOdd");
    }
    if (!cut.segments.length) return new lib.CrossSection([]);
    // Signed projections of faces above the cut cancel where both sides of a
    // shell project onto the same area, retaining recesses and through-holes.
    const faces = triangles.map(({a,b,c}) => clipAtHeight([a,b,c], z, true).map(xy))
      .filter(face => face.length >= 3);
    const section = new lib.CrossSection(faces, "NonZero");
    if (!section.isEmpty()) return section;
    section.delete();
    const hits = cut.segments.flatMap(({a,b}) => [xy(a), xy(b)]);
    return lib.CrossSection.hull([hits]);
  }
  function projectBand(base: number, top: number) {
    const polygons: Vec2[][] = [];
    for (const {a,b,c} of triangles) {
      const polygon = clipAtHeight(clipAtHeight([a,b,c], base, true), top, false).map(xy);
      if (polygon.length < 3) continue;
      const area = polygon.reduce((sum,[x,y],i) => {
        const next = polygon[(i+1) % polygon.length];
        return sum + x * next[1] - y * next[0];
      }, 0);
      if (area) polygons.push(area < 0 ? polygon.reverse() : polygon);
    }
    return new lib.CrossSection(polygons, "Positive");
  }
  return { bounds, slice, projectBand };
}
