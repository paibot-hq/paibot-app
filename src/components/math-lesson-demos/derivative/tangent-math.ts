// The numbers behind derivative/tangent's secant demo (./tangent.tsx): the secant through P(1, f(1)) and Q(1 + h, f(1 + h)),
// h = k/20 (tests: tests/unit/math-demos-g4.test.mjs).

export interface SecantCurve {
  key: 'square' | 'cubic';
  label: string; // the same in every language
  f: (x: number) => number;
  slope: number; // f′(1)
  kMin: number; kMax: number; k0: number;
  view: { x: [number, number]; y: [number, number] };
}

export const CURVES: readonly SecantCurve[] = [
  { key: 'square', label: 'y = x²', f: x => x * x, slope: 2, kMin: -40, kMax: 40, k0: 20, view: { x: [-1.5, 3.5], y: [-1, 10] } },
  { key: 'cubic', label: 'y = x³ − x² − 2x', f: x => x ** 3 - x * x - 2 * x, slope: -1, kMin: -30, kMax: 30, k0: -30, view: { x: [-1.5, 3], y: [-4, 6] } },
];

export const P_X = 1;
export const PRESET_KS = [20, 10, -10, 1]; // h = 1, 0.5, −0.5, 0.05

// The secant's slope (f(1 + h) − f(1))/h, or null when h = 0 (P and Q are one point).
export function secantSlope(curve: SecantCurve, k: number): number | null {
  if (k === 0) return null;
  const h = k / 20;
  return (curve.f(P_X + h) - curve.f(P_X)) / h;
}
