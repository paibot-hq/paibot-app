// fraction/meaning's number-line demos: a fraction n/d as a point on a number line, and as a mixed number.

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export { gcd };

// The numerator over d2 closest to n/d (the smaller one on a tie), kept within lo..hi: the point stays near where it was
// when the denominator changes.
export function nearestNumerator(n: number, d: number, d2: number, lo: number, hi: number): number {
  const exact = n * d2 / d;
  const below = Math.floor(exact), above = below + 1;
  const pick = exact - below <= above - exact ? below : above;
  return Math.min(hi, Math.max(lo, pick));
}

// n/d as a whole number and a proper fraction: n = q d + r.
export const mixedOf = (n: number, d: number) => ({ q: Math.floor(n / d), r: n % d });
