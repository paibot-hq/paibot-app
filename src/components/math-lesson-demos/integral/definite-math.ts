// The numbers behind integral/definite's riemann demo (./definite.tsx): n rectangles under y = f(x) on [a, b], their
// heights taken at the left end, the right end or the middle of each piece (tests: tests/unit/math-demos-g4.test.mjs).

export type Rule = 'left' | 'mid' | 'right';

export interface RiemannCurve {
  key: 'car' | 'line';
  label: string;
  f: (x: number) => number;
  a: number; b: number; exact: number; n0: number;
  view: { x: [number, number]; y: [number, number] };
  axes: [string, string];
  integrand: string; // what the exact value integrates, "v dt"
}

export const CURVES: readonly RiemannCurve[] = [
  { key: 'car', label: 'v = 0.3t²', f: x => 0.3 * x * x, a: 0, b: 10, exact: 100, n0: 5, view: { x: [-0.5, 10.5], y: [-2, 32] }, axes: ['t', 'v'], integrand: 'v dt' },
  { key: 'line', label: 'y = x − 2', f: x => x - 2, a: 0, b: 4, exact: 0, n0: 4, view: { x: [-0.5, 4.5], y: [-2.5, 2.5] }, axes: ['x', 'y'], integrand: '(x − 2) dx' },
];

export const N_MAX = 60;

// The n rectangles: each one's left end, width and (signed) height.
export function rectangles(curve: RiemannCurve, n: number, rule: Rule): { x: number; w: number; h: number }[] {
  const dx = (curve.b - curve.a) / n, at = rule === 'left' ? 0 : rule === 'mid' ? 0.5 : 1;
  return Array.from({ length: n }, (_, i) => {
    const x = curve.a + i * dx;
    return { x, w: dx, h: curve.f(x + at * dx) };
  });
}

// The signed sum of their areas.
export const riemannSum = (curve: RiemannCurve, n: number, rule: Rule) =>
  rectangles(curve, n, rule).reduce((sum, r) => sum + r.w * r.h, 0);
