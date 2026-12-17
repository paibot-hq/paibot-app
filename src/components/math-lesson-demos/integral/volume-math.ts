// The numbers behind integral/volume's disks demo (./volume.tsx): a solid of revolution as n disks of equal thickness, each
// of radius f at the middle of its piece (tests: tests/unit/math-demos-g4.test.mjs).

export interface DiskCurve {
  key: 'sphere' | 'reciprocal';
  label: string;
  f: (x: number) => number;
  a: number; b: number;
  exact: number; exactText: string;
  view: { x: [number, number]; y: [number, number] };
}

export const CURVES: readonly DiskCurve[] = [
  { key: 'sphere', label: 'y = √(4 − x²)', f: x => Math.sqrt(Math.max(0, 4 - x * x)), a: -2, b: 2, exact: 32 * Math.PI / 3, exactText: '32π/3', view: { x: [-2.5, 2.5], y: [-2.5, 2.5] } },
  { key: 'reciprocal', label: 'y = 1/x', f: x => 1 / x, a: 1, b: 3, exact: 2 * Math.PI / 3, exactText: '2π/3', view: { x: [-0.5, 3.5], y: [-1.5, 1.5] } },
];

export const N_MAX = 40;

// The disks: each one's left end, thickness and radius f(m) at the middle m.
export function disks(curve: DiskCurve, n: number): { x: number; dx: number; r: number }[] {
  const dx = (curve.b - curve.a) / n;
  return Array.from({ length: n }, (_, i) => ({ x: curve.a + i * dx, dx, r: curve.f(curve.a + (i + 0.5) * dx) }));
}

// π Σ f(m)² Δx.
export const diskSum = (curve: DiskCurve, n: number) => Math.PI * disks(curve, n).reduce((sum, d) => sum + d.r * d.r * d.dx, 0);

// One scale for both axes (the side view of the sphere is then a circle, and each disk's radius is to scale with its
// thickness): the largest that fits the width and at most `maxHeight`, the view centred across. Margins in px.
export function equalScale(view: DiskCurve['view'], width: number, maxHeight: number, m: { l: number; r: number; t: number; b: number }) {
  const { x: [x0, x1], y: [y0, y1] } = view;
  const s = Math.min((width - m.l - m.r) / (x1 - x0), (maxHeight - m.t - m.b) / (y1 - y0));
  const height = Math.round((y1 - y0) * s + m.t + m.b);
  const left = m.l + ((width - m.l - m.r) - (x1 - x0) * s) / 2;
  return { s, height, X: (x: number) => left + (x - x0) * s, Y: (y: number) => m.t + (y1 - y) * s };
}
