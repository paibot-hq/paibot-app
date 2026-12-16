// The numbers behind linear-map/matrix-rep's basis-view demo (./matrix-rep.tsx), tested in tests/unit/math-demos-g3.test.mjs.

import { frac } from '../linear-function/kit/format.ts';
import type { M2 } from './kernel-image-math.ts';

type V = readonly [number, number];

export const MAPS: readonly { key: 'mirror' | 'shear' | 'stretch'; A: M2 }[] = [
  { key: 'mirror', A: [[0, 1], [1, 0]] },
  { key: 'shear', A: [[1, 1], [0, 1]] },
  { key: 'stretch', A: [[2, 0], [0, 1]] },
];

// The matrix of f(x) = Ax with respect to the basis b₁, b₂ (integer vectors): B = P⁻¹AP with P = (b₁ b₂), as numbers and
// as fractions in lowest terms; null when det P = 0. Column j of B holds the coordinates of f(b_j) in b₁, b₂.
export function rep(A: M2, b1: V, b2: V) {
  const det = b1[0] * b2[1] - b2[0] * b1[1];
  if (det === 0) return null;
  const AP = [[A[0][0] * b1[0] + A[0][1] * b1[1], A[0][0] * b2[0] + A[0][1] * b2[1]], [A[1][0] * b1[0] + A[1][1] * b1[1], A[1][0] * b2[0] + A[1][1] * b2[1]]];
  const adj = [[b2[1], -b2[0]], [-b1[1], b1[0]]]; // det · P⁻¹
  const N = [0, 1].map(i => [0, 1].map(j => adj[i][0] * AP[0][j] + adj[i][1] * AP[1][j]));
  return {
    det,
    B: N.map(r => r.map(x => x / det)) as unknown as M2,
    text: N.map(r => r.map(x => frac(x, det))),
    diagonal: N[0][1] === 0 && N[1][0] === 0,
  };
}
