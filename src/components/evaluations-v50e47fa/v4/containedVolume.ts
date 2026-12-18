
import { sampledVolumeShell } from "../sampledVolumeShell";
import { boxPatch, type EvidenceLayer, type VolumeCell } from "./evidence";
import type { TriangleGrid, Vec3 } from "./geometry";
import { coveredIntervalAir } from "./refinementAir";
import type { FloorField, FloorSample } from "./surfaces";

const EPSILON = 1e-5;

function clipPlane(vertices: Vec3[], axis: 0 | 1, boundary: number, sign: number) {
  const output: Vec3[] = [];
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i], b = vertices[(i + 1) % vertices.length];
    const da = (a[axis] - boundary) * sign, db = (b[axis] - boundary) * sign;
    if (da >= 0) output.push(a);
    if ((da >= 0) === (db >= 0)) continue;
    const t = da / (da - db);
    output.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]);
  }
  return output;
}

/** A center ray establishes the interval's identity. Corner and edge probes
 * identify its floor and first cover across the cell; triangle clipping also
 * catches thin obstructions entirely between those probes. */
export function containedCells(field: FloorField, grid: TriangleGrid, diagonal: number, minimum: number) {
  const cells = new Map<number, VolumeCell>();
  const half = field.sampleFeet / 2;
  const inset = half - EPSILON;
  for (const sample of coveredIntervalAir(field, grid, diagonal, minimum)) {
    if (sample.area <= 0 || sample.levelId < 0 || sample.roofLid) continue;
    const [x, y, z] = sample.position;
    let bottom = z, top = z + (sample.clearance ?? 0);
    let supported = true;
    for (const dx of [-inset, 0, inset]) {
      for (const dy of [-inset, 0, inset]) {
        if (dx === 0 && dy === 0) continue;
        const hits = grid.verticalIntersections(x + dx, y + dy);
        const floor = hits.filter(hit => Math.abs(hit.normalZ) >= .68 && Math.abs(hit.z - z) <= field.sampleFeet * .5)
          .sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z))[0];
        const ceiling = floor && hits.find(hit => hit.z > floor.z + EPSILON);
        if (!floor || !ceiling) {
          supported = false;
          break;
        }
        bottom = Math.max(bottom, floor.z);
        top = Math.min(top, ceiling.z);
      }
      if (!supported) break;
    }
    if (!supported || top - bottom < minimum - EPSILON) continue;

    const min: Vec3 = [x - half, y - half, bottom];
    const max: Vec3 = [x + half, y + half, top];
    for (const triangle of grid.trianglesInBounds(min, max)) {
      let polygon = [triangle.a, triangle.b, triangle.c];
      polygon = clipPlane(polygon, 0, x - inset, 1);
      polygon = clipPlane(polygon, 0, x + inset, -1);
      polygon = clipPlane(polygon, 1, y - inset, 1);
      polygon = clipPlane(polygon, 1, y + inset, -1);
      if (!polygon.length) continue;
      const low = Math.min(...polygon.map(p => p[2]));
      const high = Math.max(...polygon.map(p => p[2]));
      if (high <= bottom + EPSILON || low >= top - EPSILON) continue;
      // An overhead fragment wholly between probes still sets the top of the
      // prism. A face crossing the floor (a wall, for example) rejects it.
      top = low > bottom + EPSILON ? low : bottom;
    }
    if (top - bottom >= minimum - EPSILON) cells.set(sample.id, { min, max: [max[0], max[1], top] });
  }
  return cells;
}

export function sampledCellVolume(samples: FloorSample[], cells: Map<number, VolumeCell>) {
  return samples.reduce((sum, sample) => {
    const cell = cells.get(sample.id);
    return cell ? sum + sample.area * (cell.max[2] - cell.min[2]) : sum;
  }, 0);
}

export function containedVolumeLayer(
  base: Pick<EvidenceLayer, "id" | "label" | "color" | "status" | "components" | "opacity">,
  samples: FloorSample[], cells: Map<number, VolumeCell>, fixedHeight?: number,
): EvidenceLayer {
  const volumeCells = samples.flatMap(sample => {
    const cell = cells.get(sample.id);
    if (!cell) return [];
    if (fixedHeight === undefined) return [cell];
    const top = Math.min(cell.max[2], cell.min[2] + fixedHeight);
    return [{ min: cell.min, max: [cell.max[0], cell.max[1], top] as Vec3 }];
  });
  const boxes = Float32Array.from(volumeCells.flatMap(cell => boxPatch(cell.min, cell.max)));
  const shell = sampledVolumeShell(boxes);
  return { ...base, kind: "volume", lineStyle: "solid", volumeCells,
    triangles: shell?.triangles ?? boxes, segments: shell?.segments,
    hideInternalEdges: true, shown: volumeCells.length, total: volumeCells.length };
}
