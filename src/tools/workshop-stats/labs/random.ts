// Chance for the statistics labs: a seeded generator (the same start on the server and in the browser, and in the tests), and
// the draws and distributions the lessons use.

export type Random = () => number;

// mulberry32: numbers in [0, 1) from a seed.
export function seeded(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How many of `n` say yes when each does with probability `p`.
export function binomial(random: Random, n: number, p: number) {
  let yes = 0;
  for (let i = 0; i < n; i++) if (random() < p) yes++;
  return yes;
}

// One value of the normal distribution (Box and Muller).
export const normal = (random: Random, mean = 0, sd = 1) =>
  mean + sd * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

// The share of a normal distribution below z, to about seven digits (Abramowitz and Stegun 26.2.17).
export function normalBelow(z: number): number {
  if (z < 0) return 1 - normalBelow(-z);
  const t = 1 / (1 + 0.2316419 * z);
  const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI)
    * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return 1 - tail;
}

export const sum = (values: readonly number[]) => values.reduce((s, v) => s + v, 0);
export const mean = (values: readonly number[]) => sum(values) / values.length;
export const variance = (values: readonly number[]) => { const m = mean(values); return mean(values.map(v => (v - m) ** 2)); };
export const sd = (values: readonly number[]) => Math.sqrt(variance(values));
export function median(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b), half = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(half)] : (sorted[half - 1] + sorted[half]) / 2;
}
