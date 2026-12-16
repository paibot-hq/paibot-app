// The numbers behind derivative/parametric's velocity demo (./parametric.tsx): a point (x(t), y(t)) at t = kπ/24, its
// velocity (dx/dt, dy/dt) and the slope dy/dx, vertical where dx/dt = 0 (judged on k) (tests:
// tests/unit/math-demos-g4.test.mjs).

export interface ParamCurve {
  key: 'ellipse' | 'figure8';
  label: string;
  x: (t: number) => number; y: (t: number) => number;
  dx: (t: number) => number; dy: (t: number) => number;
  vertical: readonly number[]; // the ks where dx/dt = 0
  k0: number;
  view: { x: [number, number]; y: [number, number] };
}

export const K_MAX = 48;
export const tOf = (k: number) => k * Math.PI / 24;

export const CURVES: readonly ParamCurve[] = [
  {
    key: 'ellipse', label: 'x = 3cos t, y = 2sin t',
    x: t => 3 * Math.cos(t), y: t => 2 * Math.sin(t), dx: t => -3 * Math.sin(t), dy: t => 2 * Math.cos(t),
    vertical: [0, 24, 48], k0: 6, view: { x: [-4, 4], y: [-3, 3] },
  },
  {
    key: 'figure8', label: 'x = 2sin t, y = sin 2t',
    x: t => 2 * Math.sin(t), y: t => Math.sin(2 * t), dx: t => 2 * Math.cos(t), dy: t => 2 * Math.cos(2 * t),
    vertical: [12, 36], k0: 4, view: { x: [-3, 3], y: [-1.6, 1.6] },
  },
];

// dy/dx at t = kπ/24, or null where dx/dt = 0 (the tangent is then parallel to the y-axis: dy/dt ≠ 0 at those ks).
export function slopeAt(curve: ParamCurve, k: number): number | null {
  if (curve.vertical.includes(k)) return null;
  const t = tOf(k);
  return curve.dy(t) / curve.dx(t);
}
