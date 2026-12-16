// The numbers behind square-function/intersection's line-slide demo (./intersection.tsx), tested in
// tests/unit/math-demos-g3.test.mjs. The parabola y = ax² (a = 1, 2 or −1) and the line y = mx + n (m, n multiples of 0.5).

import { poly } from '../linear-function/kit/format.ts';

export type Count = 2 | 1 | 0;

// How many points the two share, from ax² − mx − n = 0. With M = 2m and N = 2n (integers), 4(m² + 4an) = M² + 8aN, an
// integer, so a tangent line is told exactly (no float error).
export function count(a: number, m: number, n: number): Count {
  const M = Math.round(2 * m), N = Math.round(2 * n), d = M * M + 8 * a * N;
  return d > 0 ? 2 : d === 0 ? 1 : 0;
}

// The common points, left to right.
export function points(a: number, m: number, n: number): [number, number][] {
  const c = count(a, m, n);
  if (c === 0) return [];
  if (c === 1) { const x = m / (2 * a); return [[x, m * x + n]]; }
  const r = Math.sqrt(m * m + 4 * a * n);
  const xs = [(m - r) / (2 * a), (m + r) / (2 * a)].sort((p, q) => p - q);
  return xs.map(x => [x, m * x + n]);
}

// The equation as shown: ax² − mx − n = 0, multiplied by −1 when a = −1 so that x² comes first with a plus sign.
export function equation(a: number, m: number, n: number): string {
  const s = a < 0 ? -1 : 1;
  return `${poly([[s * a, 'x²'], [-s * m, 'x'], [-s * n, '']])} = 0`;
}

// The window: x −4…4, y −8…12 for an upward parabola, −12…8 for a downward one (the line's y-intercept always inside).
export const viewOf = (a: number) => ({ x: [-4, 4] as const, y: (a > 0 ? [-8, 12] : [-12, 8]) as readonly [number, number] });
