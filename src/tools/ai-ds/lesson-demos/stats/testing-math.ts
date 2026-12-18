// The numbers behind stats/testing's demos (./testing.tsx), apart so that the tests can check them
// (../../testing-demo.test.mjs): the standard normal distribution, p values, and the power of a one-sided z test.

import type { Lang } from '../lang';

// erfc(x) to a relative error below 1.2e-7 (Numerical Recipes' erfcc, Chebyshev fit).
export function erfc(x: number) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806
    + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

// The density φ(x), the distribution function Φ(x) and the upper tail 1 − Φ(x) (accurate far into the tail).
export const density = (x: number) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
export const upperTail = (x: number) => 0.5 * erfc(x / Math.SQRT2);
export const cdf = (x: number) => 0.5 * erfc(-x / Math.SQRT2);

export type Sides = 'two' | 'one';
// The p value of an observed z: two-sided, both tails beyond |z|; one-sided (H1: μ > μ0), the tail right of z.
export const pValue = (z: number, sides: Sides) => sides === 'two' ? Math.min(1, 2 * upperTail(Math.abs(z))) : upperTail(z);

// The rejection boundaries the demo draws (|z| beyond them, or z beyond them one-sided).
export const CRITICAL: Record<Sides, Record<'0.05' | '0.01', number>> = {
  two: { '0.05': 1.96, '0.01': 2.576 },
  one: { '0.05': 1.645, '0.01': 2.326 },
};

export const P_FLOOR = 0.0001;
// A p value to four decimals, or "0.0001 未満" below that. Given α, a p that is not α but would read the same as α at four
// decimals (two-sided z = 1.96: 0.049996, not "0.0500") gets more decimals, until it reads apart from α.
const BELOW_FLOOR: Record<Lang, string> = { ja: '0.0001 未満', en: 'below 0.0001', zh: '小于 0.0001' };
export function formatP(p: number, alpha?: number, lang: Lang = 'ja') {
  if (p < P_FLOOR) return BELOW_FLOOR[lang];
  if (alpha !== undefined && p !== alpha) {
    for (let d = 4; d <= 10; d++) if (p.toFixed(d) !== alpha.toFixed(d)) return p.toFixed(d);
  }
  return p.toFixed(4);
}

// z = (x̄ − μ0) / (σ/√n); σ and n are positive in the demo.
export const zScore = (diff: number, sigma: number, n: number) => diff / (sigma / Math.sqrt(n));

// alpha-beta: α buttons and their boundaries c = z_{1−α} (one-sided).
export const ALPHAS = [
  { alpha: 0.1, label: '0.10', c: 1.282 },
  { alpha: 0.05, label: '0.05', c: 1.645 },
  { alpha: 0.01, label: '0.01', c: 2.326 },
  { alpha: 0.001, label: '0.001', c: 3.09 },
] as const;

// Under H1 the statistic is N(d√n, 1): β = P(z < c) under H1 = Φ(c − d√n), the power 1 − β.
export function power(d: number, n: number, c: number) {
  const shift = d * Math.sqrt(n);
  const beta = cdf(c - shift);
  return { shift, beta, power: 1 - beta };
}
