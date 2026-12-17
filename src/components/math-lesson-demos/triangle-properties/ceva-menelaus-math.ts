// triangle-properties/ceva-menelaus's demo math. The triangle A(1.5, 4), B(0, 0), C(6, 0); F = A + s(B − A) on AB,
// D = B + d(C − B) on BC and E = C + e(A − C) on CA, so that AF/FB = s/(1 − s), BD/DC = d/(1 − d), CE/EA = e/(1 − e).

export type Pt = [number, number];
export const A: Pt = [1.5, 4], B: Pt = [0, 0], C: Pt = [6, 0];
// Points keep 5% of a side away from its ends.
export const EDGE = 0.05;
export const clampT = (t: number) => Math.max(EDGE, Math.min(1 - EDGE, t));

const along = (p: Pt, q: Pt, t: number): Pt => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
export const onAB = (s: number) => along(A, B, s);
export const onBC = (d: number) => along(B, C, d);
export const onCA = (e: number) => along(C, A, e);
export const ratio = (t: number) => t / (1 - t);

// Where the lines pq and rs meet (null when parallel).
export function meet(p: Pt, q: Pt, r: Pt, s: Pt): Pt | null {
  const d1: Pt = [q[0] - p[0], q[1] - p[1]], d2: Pt = [s[0] - r[0], s[1] - r[1]];
  const den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((r[0] - p[0]) * d2[1] - (r[1] - p[1]) * d2[0]) / den;
  return along(p, q, t);
}

// The product as the demo shows it (three decimal places). The verdict "one point" is read from this same number, so the
// two can never disagree: "1.000" and "they meet at one point" go together, "1.008" never claims one point.
export const productText = (product: number) => product.toFixed(3);
export const isOne = (product: number) => productText(product) === '1.000';

// Ceva: the three ratios, their product, and where AD, BE, CF meet (one point, or the small triangle they enclose).
export function ceva(s: number, d: number, e: number) {
  const F = onAB(s), D = onBC(d), E = onCA(e);
  const r = [ratio(s), ratio(d), ratio(e)] as const, product = r[0] * r[1] * r[2];
  const one = isOne(product);
  const P1 = meet(A, D, B, E)!, P2 = meet(B, E, C, F)!, P3 = meet(C, F, A, D)!;
  return { F, D, E, ratios: r, product, one, point: one ? P1 : null, small: [P1, P2, P3] as Pt[] };
}

// The parameter of the point `name` that makes the product exactly 1 with the other two held, or null when it would be
// within 5% of an end of its side.
export function exactFor(name: 'F' | 'D' | 'E', t: { F: number; D: number; E: number }): number | null {
  const others = name === 'F' ? ratio(t.D) * ratio(t.E) : name === 'D' ? ratio(t.F) * ratio(t.E) : ratio(t.F) * ratio(t.D);
  const want = 1 / others, v = want / (1 + want);
  return v < EDGE - 1e-12 || v > 1 - EDGE + 1e-12 ? null : v;
}

// A dragged point that comes within `within` (of its side's length) of the exact position snaps onto it, so that the
// product reads 1.000 and the lines meet at one point; farther away it follows the finger.
export const SNAP = 0.012;
export function snapCeva(name: 'F' | 'D' | 'E', v: number, t: { F: number; D: number; E: number }, within = SNAP) {
  const exact = exactFor(name, { ...t, [name]: v });
  return exact !== null && Math.abs(v - exact) <= within ? exact : v;
}

// "Match E": the e that makes the product 1, or why it can't be used (CE/EA under 1/19 or over 19, within 5% of an end).
export function matchE(s: number, d: number): { e: number } | { far: number } {
  const want = 1 / (ratio(s) * ratio(d));
  if (want < 1 / 19 - 1e-12 || want > 19 + 1e-12) return { far: want };
  return { e: want / (1 + want) };
}

// Menelaus: the line ℓ through F (on AB) and E (on CA) meets the line BC at D, outside the side BC.
export function menelaus(s: number, e: number) {
  const F = onAB(s), E = onCA(e);
  const D = meet(F, E, B, C);
  if (!D) return { F, E, D: null, bd: NaN, dc: NaN, product: NaN };
  const bd = Math.abs(D[0] - B[0]), dc = Math.abs(C[0] - D[0]);
  return { F, E, D, bd, dc, product: ratio(s) * (bd / dc) * ratio(e) };
}
