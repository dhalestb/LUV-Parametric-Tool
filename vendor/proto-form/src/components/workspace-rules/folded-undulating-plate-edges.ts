import type { OfficePlate, OfficeVoid, Pt } from "./contracts";
import { cutOutlines } from "./folded-undulating-base-cuts";
import { undulatingDimensions } from "./folded-undulating-dimensions";

type Axis = 0 | 1;
type FloorGrid = { lines: number[][]; owner: Int32Array; width: number };
type LevelJoins = { pairs: number; length: number; missedLength: number };
export const levelJoinRule = {
  title: "Join neighboring level plates on the shared grid line",
  labels: ["Shared grid edges"],
  requirements: ["Where adjacent cut bays share a carved span at the same elevation, extend both plates to the common column grid line along that span. Keep the column guides fixed. A single bay or a pair meeting only at a corner has no shared edge to join."],
  register: registerUndulatingPlateEdges,
  measure: measureUndulatingLevelJoins,
  accepts(joins: LevelJoins) { return joins.missedLength < 1e-6; },
  // Within a level, the nearest bay owns the strip on its side of the column grid line.
  keepAssignedCell(assignedDistance: number, candidateDistance: number) {
    return assignedDistance <= candidateDistance;
  },
};

export const stepWallRule = {
  title: "Seat each interior step wall flush with the higher plate",
  labels: ["Interior tier walls"],
  get requirements() { return ["At a shared edge between different elevations, fill the wall between its four vertical L tips. Face the lower floor and finish the upper plate edge flush with that face. Leave exterior and level edges free of walls.",
    `Extend the selected wall thickness beneath the higher plate, limited by the available floor depth. Wall thickness defaults to ${undulatingDimensions().wallThickness} ft and is independent of slab thickness. Check that the finished panel contacts both slabs.`]; },
  seams: undulatingStepSeams,
  // Across a step, the higher plate extends through the gap up to the lower plate.
  seat(boundary: number, availableDepth: number, thickness: number, lowerOnNearSide: boolean) {
    const depth = Math.min(thickness, availableDepth);
    return lowerOnNearSide ? [boundary, boundary + depth] : [boundary - depth, boundary];
  },
  fitsFace(seam: Seam, center: number, depth: number, lo: number, hi: number, thickness: number) {
    const exposed = center + (seam.lowerOnNearSide ? -depth / 2 : depth / 2);
    return Math.abs(exposed - seam.boundary) < 1e-6 && Math.abs(lo - seam.start) < 1e-6
      && Math.abs(hi - seam.end) < 1e-6 && depth > 0 && depth <= thickness + 1e-6;
  },
};

const axes = [0, 1] as const;
const snap = (value: number) => Math.round(value * 1e8) / 1e8;
const ordered = (values: number[]) => [...new Set(values.map(snap))].sort((a, b) => a - b);
const area = (points: Pt[]) => points.reduce((sum, p, i) => {
  const q = points[(i + 1) % points.length];
  return sum + p[0] * q[1] - p[1] * q[0];
}, 0) / 2;

/** Register only material inside the carved openings. Ground, perimeter and column seats are fixed. */
export function registerUndulatingPlateEdges(ground: OfficePlate, cuts: OfficeVoid[], bays: OfficePlate[],
  columnLines: number[][], gap: number): FloorGrid {
  const loops = cuts.map(cut => cut.polygon);
  const polygons = [ground.polygon, ...loops, ...bays.map(bay => bay.polygon)];
  const lines = axes.map(axis => ordered([...columnLines[axis], ...polygons.flatMap(p => p.map(v => v[axis]))]));
  const [xs, ys] = lines, width = xs.length - 1, height = ys.length - 1;
  // 0 is the main plate, -1 is an open cell, and each positive index identifies one tier plate.
  const owner = new Int32Array(width * height);
  for (let row = 0; row < height; row++) {
    const y = (ys[row] + ys[row + 1]) / 2;
    const crossings = loops.flatMap(loop => loop.flatMap((p, i) => {
      const q = loop[(i + 1) % loop.length];
      return (p[1] < y) !== (q[1] < y) ? [snap(p[0])] : [];
    })).sort((a, b) => a - b);
    let crossing = 0;
    for (let col = 0; col < width; col++) {
      while (crossing < crossings.length && crossings[crossing] <= xs[col]) crossing++;
      if (crossing % 2) owner[row * width + col] = -1;
    }
  }

  const distance = new Float64Array(owner.length);
  const bounds = bays.map((bay, index) => {
    const ranges = axes.map(axis => ordered(bay.polygon.map(p => p[axis])));
    const bands = ranges.map(([from, to], axis) => {
      const edges = lines[axis];
      const start = edges.findIndex((_, i) => i + 1 < edges.length && edges[i + 1] > snap(from - gap));
      const end = edges.findIndex(edge => edge >= snap(to + gap));
      return [start, end < 0 ? edges.length - 1 : end];
    });
    for (let row = bands[1][0]; row < bands[1][1]; row++) {
      const y = (ys[row] + ys[row + 1]) / 2;
      const dy = Math.max(0, ranges[1][0] - y, y - ranges[1][1]);
      for (let col = bands[0][0]; col < bands[0][1]; col++) {
        const cell = row * width + col, previous = owner[cell];
        if (previous === 0) continue;
        const x = (xs[col] + xs[col + 1]) / 2;
        const dx = Math.max(0, ranges[0][0] - x, x - ranges[0][1]);
        const d = dx * dx + dy * dy;
        // A guide-defined bay owns its interior. Between guides, the higher floor reaches
        // the lower edge. Equal tiers split the clearance at the actual column grid line.
        if (previous > 0) {
          if (distance[cell] === 0) continue;
          const otherHeight = bays[previous - 1].zTop;
          if (d > 0 && otherHeight > bay.zTop) continue;
          if (otherHeight === bay.zTop && levelJoinRule.keepAssignedCell(distance[cell], d)) continue;
        }
        owner[cell] = index + 1;
        distance[cell] = d;
      }
    }
    return bands;
  });

  bays.forEach((bay, index) => {
    const [[left, right], [bottom, top]] = bounds[index];
    const mask = new Uint8Array((right - left) * (top - bottom));
    for (let row = bottom; row < top; row++) for (let col = left; col < right; col++) {
      mask[(row - bottom) * (right - left) + col - left] = Number(owner[row * width + col] === index + 1);
    }
    const outlines = cutOutlines(mask, xs.slice(left, right + 1), ys.slice(bottom, top + 1))
      .sort((a, b) => area(b) - area(a));
    if (!outlines.length) throw Error("An Undulating cut bay has no receiving floor area.");
    bay.polygon = outlines[0];
    if (outlines.length > 1) bay.undulatingAdditionalLoops = outlines.slice(1);
  });
  return { lines, owner, width };
}

type Seam = { axis: Axis; start: number; end: number; boundary: number; near: number; far: number;
  lower: OfficePlate; upper: OfficePlate; lowerOnNearSide: boolean };

/** Test both sides of each expected join using the original cut guides and actual column lines. */
export function measureUndulatingLevelJoins(grid: FloorGrid, outlines: Pt[][], bays: OfficePlate[],
  columns: number[][], footingGap: number): LevelJoins {
  const result = { pairs: 0, length: 0, missedLength: 0 };
  const rects = outlines.map(poly => axes.map(axis => ordered(poly.map(p => p[axis]))));
  for (const normal of axes) {
    const along = 1 - normal;
    const index = new Map(grid.lines[along].map((value, i) => [value, i]));
    const columnBand = new Map(grid.lines[normal].map((value, i) => [value, i]));
    const centers = new Set(columns[normal].map(snap));
    // Every aligned row of bays has the same two tangential guide coordinates.
    const rows = new Map<string, number[]>();
    rects.forEach((rect, i) => {
      const key = rect[along].join("/");
      const row = rows.get(key) ?? [];
      row.push(i);
      rows.set(key, row);
    });
    for (const row of rows.values()) {
      row.sort((a, b) => rects[a][normal][0] - rects[b][normal][0]);
      for (let k = 1; k < row.length; k++) {
        const a = row[k - 1], b = row[k];
        const left = rects[a][normal][1], right = rects[b][normal][0];
        if (bays[a].zTop !== bays[b].zTop || Math.abs(right - left - footingGap) > 1e-6) continue;
        // Use the column coordinate itself to avoid double rounding the two facing guide tips.
        const mid = (left + right) / 2;
        const center = [snap(mid), snap(mid - 1e-8), snap(mid + 1e-8)].find(x => centers.has(x));
        if (center === undefined) {
          result.missedLength += rects[a][along][1] - rects[a][along][0];
          continue;
        }
        const band = columnBand.get(center)!;
        const [lo, hi] = rects[a][along].map(x => index.get(x)!);
        let length = 0;
        for (let i = lo; i < hi; i++) {
          const cell = normal === 0 ? i * grid.width + band : band * grid.width + i;
          const before = grid.owner[cell - (normal === 0 ? 1 : grid.width)], after = grid.owner[cell];
          if (before === 0 || after === 0) continue; // Retained main slab separates these bays here.
          const span = grid.lines[along][i + 1] - grid.lines[along][i];
          length += span;
          if (before !== a + 1 || after !== b + 1) result.missedLength += span;
        }
        if (length > 0) result.pairs++;
        result.length += length;
      }
    }
  }
  return result;
}

/** Each interior change of owner has one common edge. Seat the entire wall under its higher floor. */
export function undulatingStepSeams(grid: FloorGrid, plates: OfficePlate[], wallThickness: number) {
  const seams: Seam[] = [];
  for (const axis of axes) {
    const along = grid.lines[axis], across = grid.lines[1 - axis];
    const cellAt = (row: number, col: number) =>
      grid.owner[axis === 0 ? col * grid.width + row : row * grid.width + col];
    let previous = new Map<string, Seam>();
    for (let row = 0; row < along.length - 1; row++) {
      const next = new Map<string, Seam>();
      let first = 0;
      for (let col = 1; col < across.length - 1; col++) {
        const a = cellAt(row, col - 1), b = cellAt(row, col);
        if (a === b) continue;
        const start = first;
        first = col;
        if (a < 0 || b < 0 || plates[a].zTop === plates[b].zTop) continue;
        const lowerOnNearSide = plates[a].zTop < plates[b].zTop;
        let depth = across[col] - across[start];
        if (lowerOnNearSide) {
          let end = col + 1;
          while (end < across.length - 1 && cellAt(row, end) === b) end++;
          depth = across[end] - across[col];
        }
        const [near, far] = stepWallRule.seat(across[col], depth, wallThickness, lowerOnNearSide);
        const key = [a, b, near, far].join("/");
        const seam = previous.get(key) ?? { axis, start: along[row], end: along[row + 1], boundary: across[col], near, far,
          lower: plates[lowerOnNearSide ? a : b], upper: plates[lowerOnNearSide ? b : a], lowerOnNearSide };
        if (!previous.has(key)) seams.push(seam);
        seam.end = along[row + 1];
        next.set(key, seam);
      }
      previous = next;
    }
  }
  return seams;
}
