import type { Segment } from "./v4/evidence";
import type { Vec3 } from "./v4/geometry";

type PlanPoint = [number, number];
type Interval = [number, number];

/** In cell units, round only corners where both adjoining sides are exposed. */
export function roundedCellBoundary(has: (dx: number, dy: number) => boolean): PlanPoint[] {
  const boundary: PlanPoint[] = [];
  const radius = 0.32;
  for (const [sx, sy, start] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]] as const) {
    if (has(sx, 0) || has(0, sy)) {
      boundary.push([sx * 0.5, sy * 0.5]);
      continue;
    }
    for (let n = 0; n <= 4; n++) {
      const angle = (start + n * 22.5) * Math.PI / 180;
      boundary.push([sx * (0.5 - radius) + radius * Math.cos(angle), sy * (0.5 - radius) + radius * Math.sin(angle)]);
    }
  }
  return boundary;
}

function mergeIntervals(intervals: Interval[]): Interval[] {
  const merged: Interval[] = [];
  for (const interval of intervals.sort((a, b) => a[0] - b[0])) {
    const previous = merged.at(-1);
    if (previous && interval[0] <= previous[1]) previous[1] = Math.max(previous[1], interval[1]);
    else merged.push(interval);
  }
  return merged;
}

type Shell = { triangles: Float32Array; segments: Segment[] };
const shells = new WeakMap<Float32Array, Shell>();

/** Display the exposed surface of the recorded boxPatch columns at their individual heights. */
export function sampledVolumeShell(boxes?: Float32Array): Shell | undefined {
  if (!boxes?.length || boxes.length % 108 !== 0) return undefined;
  const cached = shells.get(boxes);
  if (cached) return cached;
  const step = boxes[3] - boxes[0];
  if (!(step > 0)) return undefined;
  const columns = new Map<string, { col: number; row: number; x: number; y: number; spans: Interval[] }>();
  const key = (col: number, row: number) => col + "," + row;
  for (let i = 0; i < boxes.length; i += 108) {
    const col = Math.round((boxes[i] - boxes[0]) / step);
    const row = Math.round((boxes[i + 1] - boxes[1]) / step);
    const id = key(col, row);
    const column = columns.get(id) ?? { col, row, x: (boxes[i] + boxes[i + 3]) / 2, y: (boxes[i + 1] + boxes[i + 7]) / 2, spans: [] };
    column.spans.push([boxes[i + 2], boxes[i + 20]]);
    columns.set(id, column);
  }
  for (const column of columns.values()) column.spans = mergeIntervals(column.spans);
  const triangles: number[] = [];
  const segments: Segment[] = [];
  for (const { col, row, x, y, spans } of columns.values()) {
    const neighbor = (dx: number, dy: number) => columns.get(key(col + dx, row + dy))?.spans ?? [];
    const vertex = ([u, v]: PlanPoint, z: number): Vec3 => [x + u * step, y + v * step, z];
    for (const [bottom, top] of spans) {
      const ring = roundedCellBoundary((dx, dy) => neighbor(dx, dy).some(([low, high]) => low < top && high > bottom));
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const aLow = vertex(a, bottom), bLow = vertex(b, bottom);
        const aHigh = vertex(a, top), bHigh = vertex(b, top);
        triangles.push(x, y, bottom, ...bLow, ...aLow, x, y, top, ...aHigh, ...bHigh);

        // Curved edges are exposed. Straight grid edges may be partly or wholly shared.
        const adjacent = a[0] === b[0] && Math.abs(a[0]) === 0.5 ? neighbor(Math.sign(a[0]), 0)
          : a[1] === b[1] && Math.abs(a[1]) === 0.5 ? neighbor(0, Math.sign(a[1])) : [];
        if (!adjacent.some(([low]) => low === bottom)) segments.push({ a: aLow, b: bLow });
        if (!adjacent.some(([, high]) => high === top)) segments.push({ a: aHigh, b: bHigh });
        const wall = (low: number, high: number) => {
          const p = vertex(a, low), q = vertex(b, low), r = vertex(b, high), s = vertex(a, high);
          triangles.push(...p, ...q, ...r, ...p, ...r, ...s);
        };
        let low = bottom;
        for (const [nextLow, nextHigh] of adjacent) {
          if (nextLow >= top) break;
          if (nextLow > low) wall(low, nextLow);
          low = Math.max(low, nextHigh);
          if (low >= top) break;
        }
        if (low < top) wall(low, top);
      }
    }
  }
  const shell = { triangles: Float32Array.from(triangles), segments };
  shells.set(boxes, shell);
  return shell;
}
