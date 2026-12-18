import { horizontalDirections, type TriangleGrid, type Vec3 } from "./geometry";
import { cellKey, type ColumnRecord, type FloorField, type FloorSample } from "./surfaces";

// Vertical rays can hit both triangles at the diagonal of a quad. Count the
// physical face once. Opposing normals at a coincident face are ambiguous.
function crossings(hits: ColumnRecord["hits"]) {
  const planes: { z: number; sign: number }[] = [];
  for (const hit of hits) {
    const last = planes[planes.length - 1];
    const sign = Math.sign(hit.normalZ);
    if (last && Math.abs(last.z - hit.z) < 1e-6) {
      if (last.sign !== sign) last.sign = 0;
    } else {
      planes.push({ z: hit.z, sign });
    }
  }
  return planes;
}

/** Adapted from 70b622d. Adjacent planes bound the entire tested vertical interval. */
export function coveredIntervalAir(field: FloorField, grid: TriangleGrid, planDiagonal: number, minimumFeet: number) {
  const air: FloorSample[] = [];
  const directions = horizontalDirections(8);
  for (const column of field.columns) {
    const samples = field.byCell.get(cellKey(column.ix, column.iy)) ?? [];
    const candidates = samples.filter(s => s.floorClass === "sheltered" && s.clearance !== null && s.clearance >= minimumFeet);
    if (!candidates.length) continue;
    const planes = crossings(column.hits);
    for (const sample of candidates) {
      const clearance = sample.clearance ?? 0;
      const mid: Vec3 = [column.x, column.y, sample.position[2] + clearance / 2];
      const cut = planes.findIndex(p => p.z > mid[2]);
      if (cut <= 0 || Math.abs(planes[cut - 1].z - sample.position[2]) > 1e-5
        || Math.abs(planes[cut].z - sample.position[2] - clearance) > 1e-5) continue;
      // Complete pairs below and above establish an exterior gap between solids.
      // Signed crossings balance for either consistent OBJ winding convention.
      const balanced = (group: typeof planes) => group.length >= 2 && group.every(p => p.sign !== 0)
        && group.reduce((sum, p) => sum + p.sign, 0) === 0;
      // Architectural sheet models may represent floor and ceiling as
      // separate, equally wound single faces. A consistently wound solid
      // has opposite crossings, even when the entire OBJ is reversed.
      const allSheets = planes[0].sign !== 0 && planes.every(p => p.sign === planes[0].sign);
      if (allSheets || (balanced(planes.slice(0, cut)) && balanced(planes.slice(cut)))) {
        air.push(sample);
        continue;
      }
      // Open, single-surface models need independent evidence that this interval
      // is air. A clear lateral path beyond the model supplies that evidence.
      const probe: Vec3 = [column.x, column.y, sample.position[2] + (minimumFeet === 7 ? Math.min(3.5, clearance / 2) : clearance / 2)];
      if (directions.some(direction => !grid.raycast(probe, direction, planDiagonal + 2))) air.push(sample);
    }
  }
  return air;
}
