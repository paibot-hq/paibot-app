// The numbers behind linear-function/proportion's a-slider demo (./proportion.tsx), tested in
// tests/unit/math-demos-g3.test.mjs.

export type PropMode = 'direct' | 'inverse';

// The constant's range and step: y = ax with a in −6…6 by 0.5, y = a/x with a in −24…24 by 1; 0 is never taken.
export const A_RANGE: Record<PropMode, { min: number; max: number; step: number; start: number }> = {
  direct: { min: -6, max: 6, step: 0.5, start: 1.5 },
  inverse: { min: -24, max: 24, step: 1, start: 12 },
};

// a moved onto 0 goes on to ±step in the direction it was moving (or keeps its old sign when the direction is unknown).
export function skipZero(a: number, dir: number, step: number, old: number): number {
  if (a !== 0) return a;
  const sign = dir !== 0 ? Math.sign(dir) : old < 0 ? 1 : -1;
  return sign * step;
}

// y at x (null where y = a/x has no value, x = 0).
export const yOf = (mode: PropMode, a: number, x: number): number | null => (mode === 'direct' ? a * x : x === 0 ? null : a / x);

// The table's x.
export const TABLE_X = [-3, -2, -1, 0, 1, 2, 3] as const;
