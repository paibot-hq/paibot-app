// The numbers behind inner-product/gram-schmidt's subtract demo (./gram-schmidt.tsx), tested in
// tests/unit/math-demos-g3.test.mjs.

import { frac } from '../linear-function/kit/format.ts';

type V = readonly [number, number];

// v = proj_u v + (v − proj_u v) for integer u ≠ 0 and v: the dot product, ‖u‖², the coefficient v·u/‖u‖² (unreduced, as
// the lesson writes 6/10, and reduced), the projection and the remainder (numbers and fractions), and the remainder's
// dot product with u, which is always 0. Null when u = 0.
export function split(u: V, v: V) {
  const dot = u[0] * v[0] + u[1] * v[1], uu = u[0] * u[0] + u[1] * u[1];
  if (uu === 0) return null;
  const proj: V = [dot * u[0] / uu, dot * u[1] / uu];
  const res: V = [v[0] - proj[0], v[1] - proj[1]];
  return {
    dot, uu, coef: dot / uu,
    coefRaw: `${dot < 0 ? '−' : ''}${Math.abs(dot)}/${uu}`, coefText: frac(dot, uu),
    proj, projText: [frac(dot * u[0], uu), frac(dot * u[1], uu)] as const,
    res, resText: [frac(v[0] * uu - dot * u[0], uu), frac(v[1] * uu - dot * u[1], uu)] as const,
    check: (v[0] * uu - dot * u[0]) * u[0] + (v[1] * uu - dot * u[1]) * u[1], // uu·(res·u), exactly 0
  };
}
