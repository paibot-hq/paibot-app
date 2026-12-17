// The numbers behind linear-function/two-points' drag-points demo (./two-points.tsx), tested in
// tests/unit/math-demos-g3.test.mjs. Points have integer coordinates, so the slope and the intercept are fractions.

import { MINUS, frac, gcd } from './kit/format.ts';

export type Pt = readonly [number, number];
export type Through =
  | { kind: 'same' }
  | { kind: 'vertical'; x: number }
  | { kind: 'flat'; y: number }
  | { kind: 'line'; dx: number; dy: number; slope: [number, number]; b: [number, number] }; // fractions [p, q], q > 0

const reduce = (p: number, q: number): [number, number] => {
  if (q < 0) { p = -p; q = -q; }
  const g = gcd(p, q) || 1;
  return [p / g, q / g];
};

// The line through A and B: slope (yB − yA)/(xB − xA) and intercept yA − slope·xA, both in lowest terms.
export function through(A: Pt, B: Pt): Through {
  const dx = B[0] - A[0], dy = B[1] - A[1];
  if (dx === 0 && dy === 0) return { kind: 'same' };
  if (dx === 0) return { kind: 'vertical', x: A[0] };
  if (dy === 0) return { kind: 'flat', y: A[1] };
  return { kind: 'line', dx, dy, slope: reduce(dy, dx), b: reduce(A[1] * dx - dy * A[0], dx) };
}

// y = (p/q) x + (r/s), written with fractions: "y = 2/3 x + 2", "y = −x + 1/3", "y = 3x".
export function lineText([p, q]: [number, number], [r, s]: [number, number]): string {
  const m = Math.abs(p) === q ? '' : q === 1 ? `${Math.abs(p)}` : `${Math.abs(p)}/${q} `;
  let out = `y = ${p < 0 ? MINUS : ''}${m}x`;
  if (r !== 0) out += ` ${r < 0 ? MINUS : '+'} ${frac(Math.abs(r), s)}`;
  return out;
}

// The slope as the rise over the run, then in lowest terms when that reads differently: slopeText(4, 6) = "4/6 = 2/3",
// slopeText(2, 3) = "2/3", slopeText(4, -6) = "4/(−6) = −2/3", slopeText(4, 1) = "4/1 = 4". The run is bracketed when negative.
export function slopeText(dy: number, dx: number): string {
  const num = (n: number) => (n < 0 ? MINUS : '') + Math.abs(n);
  const raw = `${num(dy)}/${dx < 0 ? `(${num(dx)})` : num(dx)}`;
  const low = frac(dy, dx);
  return raw === low ? raw : `${raw} = ${low}`;
}
