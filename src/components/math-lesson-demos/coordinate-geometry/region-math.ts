// The numbers behind coordinate-geometry/region's objective demo (./region.tsx), apart so that the tests can check them:
// the region x ≥ 0, y ≥ 0, x + y ≤ 5, x + 3y ≤ 9 (the quadrilateral below) and the line ax + by = k slid across it.

export const VERTICES: readonly [number, number][] = [[0, 0], [5, 0], [3, 2], [0, 3]];

export const values = (a: number, b: number) => VERTICES.map(([x, y]) => a * x + b * y);
export const maxValue = (a: number, b: number) => Math.max(...values(a, b));

// Where ax + by = k meets the region: nothing, one point, or a segment (its two ends).
export function cut(a: number, b: number, k: number, eps = 1e-9): [number, number][] {
  const found: [number, number][] = [];
  const add = (p: [number, number]) => { if (!found.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6)) found.push(p); };
  for (let i = 0; i < VERTICES.length; i++) {
    const p = VERTICES[i], q = VERTICES[(i + 1) % VERTICES.length];
    const fp = a * p[0] + b * p[1] - k, fq = a * q[0] + b * q[1] - k;
    if (Math.abs(fp) <= eps) add([p[0], p[1]]);
    if (Math.abs(fq) <= eps) add([q[0], q[1]]);
    if ((fp < -eps && fq > eps) || (fp > eps && fq < -eps)) {
      const s = fp / (fp - fq);
      add([p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])]);
    }
  }
  return found.length > 2 ? [found[0], found[found.length - 1]] : found;
}

// The vertices where ax + by is largest: one vertex, or the two ends of a whole side.
export function argMax(a: number, b: number) {
  const v = values(a, b), top = Math.max(...v);
  return VERTICES.filter((_, i) => Math.abs(v[i] - top) < 1e-9);
}
