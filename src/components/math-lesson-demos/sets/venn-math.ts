// sets/venn's counts demo: n(U), n(A), n(B), n(A∩B) and the four regions, kept non-negative.

export interface Counts { u: number; a: number; b: number; ab: number }
export const START: Counts = { u: 30, a: 18, b: 15, ab: 5 };
export const U_MIN = 10, U_MAX = 99;

export const abRange = (c: Counts) => ({ lo: Math.max(0, c.a + c.b - c.u), hi: Math.min(c.a, c.b) });
export const uMin = (c: Counts) => Math.max(U_MIN, c.a, c.b, c.a + c.b - c.ab);
export const regions = (c: Counts) => ({ onlyA: c.a - c.ab, both: c.ab, onlyB: c.b - c.ab, neither: c.u - (c.a + c.b - c.ab) });

// Set one count and keep the rest consistent: n(A∩B) moves to the nearer end of its range.
export function setCount(c: Counts, key: keyof Counts, v: number): Counts {
  const next = { ...c, [key]: v };
  if (key === 'u') next.u = Math.min(U_MAX, Math.max(uMin(c), v));
  if (key === 'a' || key === 'b') next[key] = Math.min(next.u, Math.max(0, v));
  const { lo, hi } = abRange(next);
  next.ab = Math.min(hi, Math.max(lo, key === 'ab' ? v : next.ab));
  return next;
}
