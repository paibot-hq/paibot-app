// The numbers behind univ-calculus/mean-value's secant demo (./mean-value.tsx): on a ≤ x ≤ b the chord AB, a point P at
// c = a + k·step inside, and the slope of the tangent at P (tests: tests/unit/math-demos-g4.test.mjs).

export interface MvtCurve {
  key: 'sqrt' | 'exp' | 'abs';
  label: string;
  f: (x: number) => number;
  df: (x: number) => number | null; // null where f is not differentiable
  a: number; b: number;
  step: number; kMax: number; k0: number; // c = a + k·step, 1 ≤ k ≤ kMax
  smooth: boolean; // differentiable inside the interval
  view: { x: [number, number]; y: [number, number] };
}

export const CURVES: readonly MvtCurve[] = [
  { key: 'sqrt', label: 'y = √x', f: Math.sqrt, df: x => 1 / (2 * Math.sqrt(x)), a: 0, b: 4, step: 0.02, kMax: 199, k0: 150, smooth: true, view: { x: [-0.5, 5], y: [-0.5, 3] } },
  { key: 'exp', label: 'y = eˣ', f: Math.exp, df: Math.exp, a: 0, b: 1, step: 0.005, kMax: 199, k0: 180, smooth: true, view: { x: [-0.5, 1.5], y: [-0.5, 3.5] } },
  { key: 'abs', label: 'y = |x|', f: Math.abs, df: x => (Math.abs(x) < 1e-12 ? null : Math.sign(x)), a: -1, b: 2, step: 0.01, kMax: 299, k0: 200, smooth: false, view: { x: [-1.5, 2.5], y: [-0.5, 2.5] } },
];

export const PARALLEL = 0.005; // |f′(c) − chord slope| below this counts as parallel

export const cOf = (curve: MvtCurve, k: number) => Number((curve.a + k * curve.step).toFixed(6));
export const chordSlope = (curve: MvtCurve) => (curve.f(curve.b) - curve.f(curve.a)) / (curve.b - curve.a);

const gap = (curve: MvtCurve, k: number): number | null => {
  const d = curve.df(cOf(curve, k));
  return d === null ? null : Math.abs(d - chordSlope(curve));
};

// Parallel: close enough, and closer than both neighbouring points, so only the point nearest the true c lights up.
export function isParallel(curve: MvtCurve, k: number): boolean {
  const g = gap(curve, k);
  if (g === null || g >= PARALLEL) return false;
  return [k - 1, k + 1].every(j => j < 1 || j > curve.kMax || (gap(curve, j) ?? Infinity) > g);
}
