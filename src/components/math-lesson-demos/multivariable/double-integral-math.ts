// The numbers behind multivariable/double-integral's slices demo (./double-integral.tsx): the volume under z = 1 + xy over
// 0 ≤ x ≤ 2, 0 ≤ y ≤ 3 (exactly 15) as n × n columns or n slabs, each valued at its lower-left corner or left edge (tests:
// tests/unit/math-demos-g4.test.mjs).

export type Mode = 'grid' | 'x' | 'y';

export const W = 2, H = 3, VOLUME = 15, N_MAX = 20;
export const height = (x: number, y: number) => 1 + x * y;
export const sliceX = (x: number) => 3 + 4.5 * x; // A(x) = ∫₀³ (1 + xy) dy
export const sliceY = (y: number) => 2 + 2 * y; // B(y) = ∫₀² (1 + xy) dx

// The colour scale of each mode (fixed): heights 1–7, A from 3 to 12, B from 2 to 8.
export const SCALE: Record<Mode, [number, number]> = { grid: [1, 7], x: [3, 12], y: [2, 8] };

// The pieces: their rectangles in the plane and the value each is coloured by.
export function pieces(mode: Mode, n: number): { x: number; y: number; w: number; h: number; v: number }[] {
  const dx = W / n, dy = H / n;
  if (mode === 'x') return Array.from({ length: n }, (_, i) => ({ x: i * dx, y: 0, w: dx, h: H, v: sliceX(i * dx) }));
  if (mode === 'y') return Array.from({ length: n }, (_, j) => ({ x: 0, y: j * dy, w: W, h: dy, v: sliceY(j * dy) }));
  const out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push({ x: i * dx, y: j * dy, w: dx, h: dy, v: height(i * dx, j * dy) });
  return out;
}

// The sum of the columns' (or slabs') volumes.
export function volumeSum(mode: Mode, n: number): number {
  const dx = W / n, dy = H / n;
  if (mode === 'grid') return pieces(mode, n).reduce((s, p) => s + p.v * dx * dy, 0);
  return pieces(mode, n).reduce((s, p) => s + p.v * (mode === 'x' ? dx : dy), 0);
}

// The closed forms the lesson's spec gives: 6 + 9((n − 1)/n)² and 6 + 9(n − 1)/n.
export const closedForm = (mode: Mode, n: number) => (mode === 'grid' ? 6 + 9 * ((n - 1) / n) ** 2 : 6 + 9 * (n - 1) / n);
