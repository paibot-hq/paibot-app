// divisors/gcd-lcm's tiles demo: an h × w rectangle tiled with s × s squares; the squares fit exactly when s is a common
// factor of h and w, and the biggest such s is the greatest common factor.

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export function commonFactors(h: number, w: number): number[] {
  const out: number[] = [];
  for (let s = 1; s <= Math.min(h, w); s++) if (h % s === 0 && w % s === 0) out.push(s);
  return out;
}

// How many whole tiles fit down and across, and what is left over (cm) at the bottom and on the right.
export function tiling(h: number, w: number, s: number) {
  return { down: Math.floor(h / s), across: Math.floor(w / s), restH: h % s, restW: w % s };
}

// Lowering h or w below s lowers s with it.
export const fitSide = (s: number, h: number, w: number) => Math.min(s, h, w);
