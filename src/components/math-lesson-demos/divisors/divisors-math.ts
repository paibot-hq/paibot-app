// divisors/divisors's rectangles demo: the factor pairs a × b = n (a ≤ b), each a way to lay n tiles in a rectangle.

export function pairs(n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let a = 1; a * a <= n; a++) if (n % a === 0) out.push([a, n / a]);
  return out;
}

// The factors in order, each counted once (a × a gives a once).
export function factors(n: number): number[] {
  const ps = pairs(n);
  const small = ps.map(([a]) => a), big = ps.map(([, b]) => b).reverse();
  return [...small, ...big.filter(b => b !== small[small.length - 1])];
}

// The pair closest to a square: the last one (largest a).
export const squarest = (n: number) => pairs(n).length - 1;

// The tile side (px) for b tiles across 320px, at most 40px.
export const tileSize = (b: number) => Math.min(40, 320 / b);
