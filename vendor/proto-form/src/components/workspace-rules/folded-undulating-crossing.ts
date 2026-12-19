import type { Pt } from "./contracts";

type Bounds = { min: Pt; max: Pt };

// An axis-aligned square clears an orthogonal floor if its center can cross the
// inset boundary while avoiding the cuts and columns expanded by its half width.
export function crossingWidth(loops: Pt[][], columns: Bounds[], half: number) {
  const obstacles = [...columns];
  const sorted = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const rows = sorted(loops.flatMap(loop => loop.map(p => p[1])));
  for (let i = 1; i < rows.length; i++) {
    const y = (rows[i - 1] + rows[i]) / 2;
    const crossings = loops.flatMap(loop => loop.flatMap((p, j) => {
      const q = loop[(j + 1) % loop.length];
      return (p[1] > y) !== (q[1] > y) ? [p[0]] : [];
    })).sort((a, b) => a - b);
    for (let j = 1; j < crossings.length; j += 2) {
      obstacles.push({ min: [crossings[j - 1], rows[i - 1]], max: [crossings[j], rows[i]] });
    }
  }

  function spans(radius: number) {
    const edge = half - radius;
    const clip = (value: number) => Math.max(-edge, Math.min(edge, Math.round(value * 1e8) / 1e8));
    const boxes = obstacles.map(b => [clip(b.min[0] - radius), clip(b.max[0] + radius),
      clip(b.min[1] - radius), clip(b.max[1] + radius)]);
    const xs = sorted([-edge, edge, ...boxes.flatMap(b => [b[0], b[1]])]);
    const ys = sorted([-edge, edge, ...boxes.flatMap(b => [b[2], b[3]])]);
    const index = (lines: number[]) => new Map(lines.map((v, i) => [v, i]));
    const xi = index(xs), yi = index(ys), stride = xs.length;
    const mask = new Int32Array(stride * ys.length);
    for (const [left, right, bottom, top] of boxes) {
      const x0 = xi.get(left)!, x1 = xi.get(right)!, y0 = yi.get(bottom)!, y1 = yi.get(top)!;
      mask[y0 * stride + x0]++; mask[y0 * stride + x1]--;
      mask[y1 * stride + x0]--; mask[y1 * stride + x1]++;
    }
    const width = stride - 1, height = ys.length - 1;
    for (let y = 0; y < height; y++) {
      let rowSum = 0;
      for (let x = 0; x < width; x++) {
        const cell = y * stride + x;
        rowSum += mask[cell];
        mask[cell] = rowSum + (y ? mask[cell - stride] : 0);
      }
    }
    const queue = new Int32Array(mask.length);
    for (let start = 0; start < height * stride; start++) {
      if (start % stride >= width || mask[start]) continue;
      let left = false, right = false, bottom = false, top = false;
      let count = 0;
      const visit = (cell: number) => {
        if (mask[cell]) return;
        mask[cell] = -1;
        queue[count++] = cell;
      };
      visit(start);
      for (let i = 0; i < count; i++) {
        const cell = queue[i], x = cell % stride, y = Math.floor(cell / stride);
        if (x === 0) left = true; else visit(cell - 1);
        if (x === width - 1) right = true; else visit(cell + 1);
        if (y === 0) bottom = true; else visit(cell - stride);
        if (y === height - 1) top = true; else visit(cell + stride);
        if ((left && right) || (bottom && top)) return true;
      }
    }
    return false;
  }

  let low = 0, high = half;
  while (high - low > 0.0025) {
    const radius = (low + high) / 2;
    if (spans(radius)) low = radius;
    else high = radius;
  }
  return 2 * low;
}
