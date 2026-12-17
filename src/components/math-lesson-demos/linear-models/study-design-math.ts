// The population and the samplers behind linear-models/study-design's strata-vs-srs demo (./study-design.tsx), tested in
// tests/unit/math-demos-g3.test.mjs.

// A small seeded generator (mulberry32): the same numbers on every render and in every test.
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A standard normal number (Box–Muller).
function normal(r: () => number): number {
  const u = 1 - r(), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// The imaginary school: 500, 400 and 300 students in grades 1–3, hours of sleep normal with means 8, 7, 6 and sd 0.5.
export const SIZES = [500, 400, 300] as const;
export const MEANS = [8, 7, 6] as const;
export const SD = 0.5;
export const N_SAMPLE = 60;
export const STRATA = [25, 20, 15] as const; // 60 split in proportion 500 : 400 : 300

export interface Student { grade: 0 | 1 | 2; hours: number }
export function population(seed = 20260415): Student[] {
  const r = rng(seed), out: Student[] = [];
  SIZES.forEach((size, g) => { for (let i = 0; i < size; i++) out.push({ grade: g as 0 | 1 | 2, hours: MEANS[g] + SD * normal(r) }); });
  return out;
}

export const mean = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

// k distinct indices out of 0…n−1 (a partial Fisher–Yates shuffle).
export function pick(n: number, k: number, r: () => number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(r() * (n - i));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, k);
}

// One draw of each method: (a) 60 students at random from all 1200, (b) 25, 20 and 15 at random from each grade. The
// indices chosen, the two sample means, and how many first-graders (a) happened to take.
export function draw(pop: readonly Student[], r: () => number) {
  const srs = pick(pop.length, N_SAMPLE, r);
  const strat: number[] = [];
  let start = 0;
  SIZES.forEach((size, g) => { strat.push(...pick(size, STRATA[g], r).map(i => start + i)); start += size; });
  return {
    srs, strat,
    srsMean: mean(srs.map(i => pop[i].hours)),
    stratMean: mean(strat.map(i => pop[i].hours)),
    grade1: srs.filter(i => pop[i].grade === 0).length,
  };
}

// The histograms: 6.6…7.8 hours in bins of 0.02 (60 bins); a value outside goes into the end bin.
export const LO = 6.6, HI = 7.8, BIN = 0.02, BINS = Math.round((HI - LO) / BIN);
export const binOf = (x: number) => Math.min(BINS - 1, Math.max(0, Math.floor((x - LO) / BIN + 1e-9)));

// The theoretical standard deviations of the two estimates, from the population itself (finite-population corrected).
export function theorySd(pop: readonly Student[]) {
  const all = pop.map(s => s.hours), mu = mean(all), N = all.length;
  const varOf = (xs: number[], m: number) => xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1);
  const srs = Math.sqrt((varOf(all, mu) / N_SAMPLE) * (1 - N_SAMPLE / N));
  let v = 0;
  SIZES.forEach((size, g) => {
    const xs = pop.filter(s => s.grade === g).map(s => s.hours), W = size / N;
    v += W * W * (varOf(xs, mean(xs)) / STRATA[g]) * (1 - STRATA[g] / size);
  });
  return { srs, strat: Math.sqrt(v) };
}
