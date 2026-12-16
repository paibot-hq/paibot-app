// The numbers behind multivariable/polar's cells demo (./polar.tsx): the disk r ≤ 3 cut into nr × nθ polar cells, each one's
// true area and the approximation r₁ΔrΔθ with its inner radius r₁ (tests: tests/unit/math-demos-g4.test.mjs).

export const RADIUS = 3;

export interface Cell { i: number; j: number; r1: number; r2: number; t1: number; t2: number; area: number; approx: number }

// Cell (i, j): rings i = 0 … nr − 1 outwards, sectors j = 0 … nθ − 1 anticlockwise from the positive x-axis.
export function cell(nr: number, nt: number, i: number, j: number): Cell {
  const dr = RADIUS / nr, dt = 2 * Math.PI / nt;
  const r1 = i * dr, r2 = (i + 1) * dr;
  return { i, j, r1, r2, t1: j * dt, t2: (j + 1) * dt, area: (r2 * r2 - r1 * r1) / 2 * dt, approx: r1 * dr * dt };
}

// approx ÷ area = 2r₁/(r₁ + r₂) for one cell; for all of them 1 − 1/nr, whatever nθ is.
export const cellRatio = (c: Cell) => (2 * c.r1) / (c.r1 + c.r2);
export function totalRatio(nr: number, nt: number): number {
  let approx = 0, area = 0;
  for (let i = 0; i < nr; i++) for (let j = 0; j < nt; j++) { const c = cell(nr, nt, i, j); approx += c.approx; area += c.area; }
  return approx / area;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

// θ = 2πj/nθ as a fraction of π ("0", "π/4", "3π/2", "2π") and in degrees (two decimals at most).
export function angleText(j: number, nt: number): { pi: string; deg: string } {
  const deg = String(Number((360 * j / nt).toFixed(2)));
  if (j === 0) return { pi: '0', deg };
  const d = gcd(2 * j, nt), num = 2 * j / d, den = nt / d;
  const top = num === 1 ? 'π' : `${num}π`;
  return { pi: den === 1 ? top : `${top}/${den}`, deg };
}
