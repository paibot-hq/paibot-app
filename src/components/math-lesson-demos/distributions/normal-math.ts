// The numbers behind distributions/normal's area demo (./normal.tsx), tested in tests/unit/math-demos-g3.test.mjs.

// The error function, by Abramowitz and Stegun 7.1.26 (error below 1.5 × 10⁻⁷, enough for four decimals).
export function erf(x: number): number {
  const s = Math.sign(x), z = Math.abs(x), t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return s * y;
}

export const cdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));
export const pdf = (x: number, mu: number, sigma: number) => Math.exp(-(((x - mu) / sigma) ** 2) / 2) / (sigma * Math.sqrt(2 * Math.PI));

// The ends a = μ + (ka/10)σ and b = μ + (kb/10)σ are kept in tenths of σ, −40…40 (the window's ends, μ ± 4σ). An end at
// the window's edge stands for the whole tail beyond it: the probability is P(X ≥ a), P(X ≤ b) or 1.
export type Tail = 'between' | 'atLeast' | 'atMost' | 'all';
export function area(ka: number, kb: number): { p: number; tail: Tail } {
  const left = ka <= -40, right = kb >= 40;
  const tail: Tail = left && right ? 'all' : right ? 'atLeast' : left ? 'atMost' : 'between';
  const lo = left ? 0 : cdf(ka / 10), hi = right ? 1 : cdf(kb / 10);
  return { p: ka === kb && tail === 'between' ? 0 : Math.max(0, hi - lo), tail };
}
