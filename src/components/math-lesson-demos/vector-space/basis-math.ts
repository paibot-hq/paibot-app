// The numbers behind vector-space/basis' coords demo (./basis.tsx), tested in tests/unit/math-demos-g3.test.mjs.

import { frac } from '../linear-function/kit/format.ts';

type V = readonly [number, number];

// The coordinates (a, b) of P with respect to the basis b₁, b₂ (P = a b₁ + b b₂), by Cramer's rule, as fractions in lowest
// terms; null when b₁, b₂ is not a basis (det = 0). P's coordinates are multiples of 0.5, b₁ and b₂ integers.
export function coords(b1: V, b2: V, P: V): { det: number; a: number; b: number; aText: string; bText: string } | null {
  const det = b1[0] * b2[1] - b1[1] * b2[0];
  if (det === 0) return null;
  const x2 = Math.round(2 * P[0]), y2 = Math.round(2 * P[1]); // 2P, integers
  const an = x2 * b2[1] - y2 * b2[0], bn = b1[0] * y2 - b1[1] * x2; // a = an / (2 det), b = bn / (2 det)
  return { det, a: an / (2 * det), b: bn / (2 * det), aText: frac(an, 2 * det), bText: frac(bn, 2 * det) };
}
