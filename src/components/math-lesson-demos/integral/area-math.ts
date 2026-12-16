// The numbers behind integral/area's signed demo (./area.tsx): on [a, b] (a = ka/10, b = kb/10) the definite integral of f,
// the areas above and below the x-axis, split at f's zeros (tests: tests/unit/math-demos-g4.test.mjs).

export interface AreaCurve {
  key: 'square' | 'cubic';
  label: string;
  f: (x: number) => number;
  F: (x: number) => number; // an antiderivative
  zeros: readonly number[]; // all simple, so f changes sign at each
  kMin: number; kMax: number; ka0: number; kb0: number; // the ends in tenths
  view: { x: [number, number]; y: [number, number] };
}

export const CURVES: readonly AreaCurve[] = [
  {
    key: 'square', label: 'y = x² − 1', f: x => x * x - 1, F: x => x ** 3 / 3 - x, zeros: [-1, 1],
    kMin: -20, kMax: 20, ka0: 0, kb0: 20, view: { x: [-2.5, 2.5], y: [-1.5, 3.5] },
  },
  {
    key: 'cubic', label: 'y = x³ − 4x² + 3x', f: x => x ** 3 - 4 * x * x + 3 * x, F: x => x ** 4 / 4 - 4 * x ** 3 / 3 + 1.5 * x * x, zeros: [0, 1, 3],
    kMin: -5, kMax: 35, ka0: 0, kb0: 30, view: { x: [-1, 4], y: [-3.5, 5] },
  },
];

export type Verdict = 'equal' | 'negative' | 'split';

export interface AreaReport {
  integral: number; above: number; below: number; total: number;
  inside: number[]; // the zeros in a ≤ x ≤ b
  verdict: Verdict;
}

export function areaReport(curve: AreaCurve, ka: number, kb: number): AreaReport {
  const a = ka / 10, b = kb / 10;
  // A zero is inside when it lies between the ends; compared in tenths so that an end on a zero counts as on it.
  const inside = curve.zeros.filter(z => z * 10 >= ka - 1e-9 && z * 10 <= kb + 1e-9);
  const cuts = [a, ...curve.zeros.filter(z => z * 10 > ka + 1e-9 && z * 10 < kb - 1e-9), b];
  let above = 0, below = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const piece = curve.F(cuts[i + 1]) - curve.F(cuts[i]);
    if (curve.f((cuts[i] + cuts[i + 1]) / 2) >= 0) above += Math.abs(piece); else below += Math.abs(piece);
  }
  // A zero strictly inside changes the sign; one only at an end does not.
  const verdict: Verdict = cuts.length > 2 ? 'split' : curve.f((a + b) / 2) >= 0 ? 'equal' : 'negative';
  return { integral: curve.F(b) - curve.F(a), above, below, total: above + below, inside, verdict };
}
