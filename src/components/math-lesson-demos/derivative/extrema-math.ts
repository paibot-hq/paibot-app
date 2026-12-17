// The numbers behind derivative/extrema's slope-sign demo (./extrema.tsx): a point P at x = k/20 on y = f(x), the sign of
// f′ judged on k at the points where f′ = 0 (tests: tests/unit/math-demos-g4.test.mjs).

export interface SignCurve {
  key: 'cubic' | 'cube';
  label: string;
  f: (x: number) => number;
  df: (x: number) => number;
  kMin: number; kMax: number; k0: number;
  flat: Record<number, 'max' | 'min' | 'none'>; // the ks where f′ = 0, and what happens there
  xView: [number, number]; // the x range with 0.3 or more to spare on each side
  yTop: [number, number]; yBottom: [number, number];
}

export const CURVES: readonly SignCurve[] = [
  {
    key: 'cubic', label: 'x³ − 9x² + 24x − 15', f: x => x ** 3 - 9 * x * x + 24 * x - 15, df: x => 3 * x * x - 18 * x + 24,
    kMin: 14, kMax: 106, k0: 30, flat: { 40: 'max', 80: 'min' }, xView: [0.4, 5.6], yTop: [-4, 10], yBottom: [-5, 15],
  },
  {
    key: 'cube', label: 'x³', f: x => x ** 3, df: x => 3 * x * x,
    kMin: -32, kMax: 32, k0: -20, flat: { 0: 'none' }, xView: [-1.9, 1.9], yTop: [-5, 5], yBottom: [-1, 8.5],
  },
];

export type SlopeState = 'up' | 'down' | 'flat';

// The sign of f′ at x = k/20, flat exactly at the listed ks.
export function slopeState(curve: SignCurve, k: number): SlopeState {
  if (k in curve.flat) return 'flat';
  return curve.df(k / 20) > 0 ? 'up' : 'down';
}
