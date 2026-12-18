// The numbers behind stats/distributions's demos (./distributions.tsx), apart so that the tests can check them
// (../../distributions-demo.test.mjs).

import type { Lang } from '../lang';

// ln k! for k = 0..m, grown as needed.
const logFacts = [0];
export function logFact(k: number) {
  for (let i = logFacts.length; i <= k; i++) logFacts.push(logFacts[i - 1] + Math.log(i));
  return logFacts[k];
}

// P(X = k) for X ~ B(n, p), through logarithms (n up to 1000 would overflow C(n, k)).
export function binomPmf(n: number, p: number, k: number) {
  if (k < 0 || k > n || !Number.isInteger(k)) return 0;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(logFact(n) - logFact(k) - logFact(n - k) + k * Math.log(p) + (n - k) * Math.log1p(-p));
}
// P(X = k) for X ~ Po(λ).
export function poisPmf(lambda: number, k: number) {
  if (k < 0 || !Number.isInteger(k)) return 0;
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return Math.exp(k * Math.log(lambda) - lambda - logFact(k));
}

// The n slider: 1-200 one by one, then 250-1000 by 50.
export const N_VALUES = [...Array.from({ length: 200 }, (_, i) => i + 1), ...Array.from({ length: 16 }, (_, i) => 250 + 50 * i)];
export const nAt = (index: number) => N_VALUES[Math.max(0, Math.min(N_VALUES.length - 1, Math.round(index)))];
// The slider position of n (the nearest allowed value).
export function nIndex(n: number) {
  let best = 0;
  N_VALUES.forEach((v, i) => { if (Math.abs(v - n) < Math.abs(N_VALUES[best] - n)) best = i; });
  return best;
}

export type Discrete = { kind: 'binom'; n: number; p: number } | { kind: 'poisson'; lambda: number };
export const mean = (d: Discrete) => (d.kind === 'binom' ? d.n * d.p : d.lambda);
export const variance = (d: Discrete) => (d.kind === 'binom' ? d.n * d.p * (1 - d.p) : d.lambda);
export const pmf = (d: Discrete, k: number) => (d.kind === 'binom' ? binomPmf(d.n, d.p, k) : poisPmf(d.lambda, k));
// The axis runs 0 to max(15, ⌈mean + 4 sd⌉), and no further than n for a binomial.
export function axisMax(d: Discrete) {
  const top = Math.max(15, Math.ceil(mean(d) + 4 * Math.sqrt(variance(d)) - 1e-9));
  return d.kind === 'binom' ? Math.min(d.n, top) : top;
}
export function cdf(d: Discrete, k: number) {
  let s = 0;
  for (let i = 0; i <= k; i++) s += pmf(d, i);
  return Math.min(1, s);
}
// The largest |P(X = k) − P(Y = k)| between B(n, p) and Po(np), over every k where either has mass.
export function maxDiff(n: number, p: number) {
  const lambda = n * p, top = Math.max(n, Math.ceil(lambda + 12 * Math.sqrt(lambda) + 20));
  let m = 0;
  for (let k = 0; k <= top; k++) m = Math.max(m, Math.abs(binomPmf(n, p, k) - poisPmf(lambda, k)));
  return m;
}

// clt-sampler: the three populations.
export type DistKey = 'dice' | 'lottery' | 'exp';
export const POPULATIONS: Record<DistKey, { label: Record<Lang, string>; mu: number; var: number; discrete: boolean }> = {
  dice: { label: { ja: 'サイコロ', en: 'Die', zh: '骰子' }, mu: 3.5, var: 35 / 12, discrete: true },
  lottery: { label: { ja: '当たりくじ', en: 'Lottery', zh: '抽奖' }, mu: 0.1, var: 0.09, discrete: true },
  exp: { label: { ja: '待ち時間', en: 'Waiting time', zh: '等待时间' }, mu: 1, var: 1, discrete: false },
};
export const SIZES = [1, 2, 5, 30] as const;
export const MAX_DRAWS = 10000;
export const EXP_BINS = 40;

// One draw from a population, for a uniform u in [0, 1). Discrete ones give whole numbers, so that a sample's sum is one too.
export function draw(key: DistKey, u: number) {
  if (key === 'dice') return Math.min(6, 1 + Math.floor(u * 6));
  if (key === 'lottery') return u < 0.1 ? 1 : 0;
  return -Math.log1p(-u);
}
// The sum of n draws (the sample mean is sum / n).
export function sampleSum(key: DistKey, n: number, random: () => number = Math.random) {
  let s = 0;
  for (let i = 0; i < n; i++) s += draw(key, random());
  return s;
}

// The histogram's range: the values k/n a discrete mean can take, or 0 to μ + 4σ/√n in 40 classes.
export function histRange(key: DistKey, n: number) {
  if (key === 'dice') return { lo: 1, hi: 6 };
  if (key === 'lottery') return { lo: 0, hi: 1 };
  return { lo: 0, hi: 1 + 4 / Math.sqrt(n) };
}

export interface Samples { key: DistKey; n: number; sums: number[]; total: number; sumSq: number }
export const noSamples = (key: DistKey, n: number): Samples => ({ key, n, sums: [], total: 0, sumSq: 0 });
// `times` more sample means (no more than 10000 in all).
export function addSamples(s: Samples, times: number, random: () => number = Math.random): Samples {
  const room = Math.max(0, Math.min(times, MAX_DRAWS - s.sums.length));
  if (!room) return s;
  const sums = s.sums.slice();
  let total = s.total, sumSq = s.sumSq;
  for (let i = 0; i < room; i++) {
    const sum = sampleSum(s.key, s.n, random), m = sum / s.n;
    sums.push(sum);
    total += m;
    sumSq += m * m;
  }
  return { ...s, sums, total, sumSq };
}
// The sample means' mean and standard deviation (divided by the count; null before two).
export function summary(s: Samples) {
  const count = s.sums.length;
  if (!count) return { count, mean: null, sd: null };
  const m = s.total / count;
  return { count, mean: m, sd: count < 2 ? null : Math.sqrt(Math.max(0, s.sumSq / count - m * m)) };
}

// The bars, heights as densities: one per possible sum for a discrete population (at sum/n, relative frequency × n), 40
// equal classes otherwise; `outside` counts exponential means beyond the range (not drawn).
export function histogram(s: Samples) {
  const count = s.sums.length;
  if (POPULATIONS[s.key].discrete) {
    const top = s.key === 'dice' ? 6 * s.n : s.n, bottom = s.key === 'dice' ? s.n : 0;
    const freq = new Array(top - bottom + 1).fill(0);
    for (const sum of s.sums) freq[Math.round(sum) - bottom]++;
    return { bars: freq.map((c, i) => ({ x: (bottom + i) / s.n, width: 1 / s.n, density: count ? (c / count) * s.n : 0 })), outside: 0 };
  }
  const { lo, hi } = histRange(s.key, s.n), width = (hi - lo) / EXP_BINS;
  const freq = new Array(EXP_BINS).fill(0);
  let outside = 0;
  for (const sum of s.sums) {
    const i = Math.floor((sum / s.n - lo) / width);
    if (i >= 0 && i < EXP_BINS) freq[i]++; else outside++;
  }
  return { bars: freq.map((c, i) => ({ x: lo + (i + 0.5) * width, width, density: count ? c / count / width : 0 })), outside };
}

export const normalPdf = (x: number, mu: number, sd: number) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
