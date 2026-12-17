// The numbers behind statistics/regression's least-squares demo (./regression.tsx), tested in
// tests/unit/math-demos-g3.test.mjs.

export const POINTS: readonly (readonly [number, number])[] = [[1, 2], [2, 4], [3, 5], [4, 4], [5, 5]];

// The residuals yᵢ − (a + b xᵢ) of the line y = a + bx, their squares and the sum L of the squares.
export function residuals(a: number, b: number) {
  const r = POINTS.map(([x, y]) => y - (a + b * x));
  const sq = r.map(e => e * e);
  return { r, sq, L: sq.reduce((s, e) => s + e, 0) };
}

// Through the mean point (3, 4): a = 4 − 3b, and then L = 10b² − 12b + 6, least at b = 0.6 (a = 2.2, L = 2.4).
export const aThroughMean = (b: number) => 4 - 3 * b;
export const lOnMeanLine = (b: number) => 10 * b * b - 12 * b + 6;
