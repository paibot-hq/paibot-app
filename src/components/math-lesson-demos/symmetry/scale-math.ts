// symmetry/scale's demo (center): triangle ABC on a grid, enlarged or reduced from the centre O by a factor k into DEF
// (D↔A, E↔B, F↔C). Points in grid squares with O = (0, 0), y up.

export type Pt = readonly [number, number];
export const A: Pt = [1, 1], B: Pt = [4, 1], C: Pt = [2, 3];
export const FACTORS = [0.5, 2, 3] as const;
export type Factor = (typeof FACTORS)[number];
export const START: Factor = 2;

export const scaleFrom = (p: Pt, k: number): Pt => [p[0] * k, p[1] * k];
export const image = (k: number) => ({ D: scaleFrom(A, k), E: scaleFrom(B, k), F: scaleFrom(C, k) });
export const dist = (p: Pt, q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1]);
// The angle at v between the sides toward p and q, in whole degrees.
export function angleAt(v: Pt, p: Pt, q: Pt) {
  const a = [p[0] - v[0], p[1] - v[1]], b = [q[0] - v[0], q[1] - v[1]];
  return Math.round((Math.acos((a[0] * b[0] + a[1] * b[1]) / (Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]))) * 180) / Math.PI);
}
// The numbers under the figure: AB → DE, BC → EF (two decimal places, so that 2.83 × 2 = 5.66 and 2.83 × 3 = 8.49 check
// out on the numbers shown), angle B = angle E.
const round2 = (x: number) => Math.round(x * 100) / 100;
export function readings(k: number) {
  const { D, E, F } = image(k);
  return {
    ab: dist(A, B), de: dist(D, E),
    bc: round2(dist(B, C)), ef: round2(dist(E, F)),
    angleB: angleAt(B, A, C), angleE: angleAt(E, D, F),
  };
}
// Are AB and DE parallel (the cross product of their directions is 0)?
export function parallel(k: number) {
  const { D, E } = image(k);
  return Math.abs((B[0] - A[0]) * (E[1] - D[1]) - (B[1] - A[1]) * (E[0] - D[0])) < 1e-9;
}
export const numText = (x: number) => (Number.isInteger(x) ? String(x) : String(round2(x)));
export const factorText = (k: number) => (k === 0.5 ? '1/2' : String(k));
