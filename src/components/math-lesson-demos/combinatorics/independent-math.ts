// combinatorics/independent's paths demo: the 2^n orders of n repeated trials (true = the event happens, ○), the orders
// with exactly r of them, and the probability nCr p^r (1 − p)^(n − r).

export type PKey = 'half' | 'p03' | 'p08';
export const P_VALUES: Record<PKey, number> = { half: 0.5, p03: 0.3, p08: 0.8 };

export function choose(n: number, r: number) {
  if (r < 0 || r > n) return 0;
  let c = 1;
  for (let i = 1; i <= r; i++) c = c * (n - r + i) / i;
  return Math.round(c);
}

// Every order of n trials, fewest ○ first, and in dictionary order (○ before ×) among those with as many.
export function orders(n: number): boolean[][] {
  const all: boolean[][] = [];
  for (let m = 0; m < 2 ** n; m++) all.push(Array.from({ length: n }, (_, i) => ((m >> (n - 1 - i)) & 1) === 0));
  const count = (o: boolean[]) => o.filter(Boolean).length;
  const key = (o: boolean[]) => o.map(h => (h ? '0' : '1')).join('');
  return all.sort((a, b) => count(a) - count(b) || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

// The probability of one order and of exactly r, as a reduced fraction when p = 1/2.
export function repeated(n: number, r: number, p: PKey) {
  const c = choose(n, r);
  if (p === 'half') {
    const den = 2 ** n, g = gcd(c, den);
    return { c, one: 1 / den, oneFrac: [1, den] as const, total: c / den, totalFrac: [c / g, den / g] as const };
  }
  const q = P_VALUES[p];
  const one = q ** r * (1 - q) ** (n - r);
  return { c, one, oneFrac: null, total: c * one, totalFrac: null };
}

export const distribution = (n: number, p: PKey) => Array.from({ length: n + 1 }, (_, r) => repeated(n, r, p).total);

// 0.1536 rather than 0.15360000000000001; "0" for an exact 0.
export const dec = (x: number, digits: number) => (Math.round(x * 10 ** digits) / 10 ** digits).toFixed(digits);
