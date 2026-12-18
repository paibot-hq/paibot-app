// The numbers behind stats/sampling's ci-rain demo (./sampling.tsx), apart so that the tests can check them
// (../../sampling-demo.test.mjs). The population is N(50, 10²) with σ = 10 known; each interval is x̄ ± z·σ/√n.

import type { Lang } from '../lang';

export const MU = 50;
export const SIGMA = 10;
export const MAX_SHOWN = 100; // intervals drawn (the newest)
export const MAX_TOTAL = 10000; // intervals made before a reset is needed
export const LEVELS = [
  { level: 90, z: 1.645 },
  { level: 95, z: 1.96 },
  { level: 99, z: 2.576 },
] as const;
export const SIZES = [4, 25, 100] as const;

// A seeded generator of uniform numbers in [0, 1) (mulberry32).
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A standard normal number (Box–Muller), from a uniform generator.
export function normal(rng: () => number) {
  const u = 1 - rng(); // (0, 1]: no log 0
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface Interval { mean: number; lo: number; hi: number; hit: boolean }

// The half-length z·σ/√n and the whole length 2·z·σ/√n.
export const halfWidth = (z: number, n: number) => z * SIGMA / Math.sqrt(n);

// One interval: n draws from N(μ, σ²), their mean x̄, and x̄ ± z·σ/√n; hit when it contains μ.
export function makeInterval(rng: () => number, n: number, z: number): Interval {
  let sum = 0;
  for (let i = 0; i < n; i++) sum += MU + SIGMA * normal(rng);
  const mean = sum / n, h = halfWidth(z, n);
  return { mean, lo: mean - h, hi: mean + h, hit: mean - h <= MU && MU <= mean + h };
}

export interface RainState { shown: Interval[]; total: number; hits: number } // shown: newest first
export const EMPTY: RainState = { shown: [], total: 0, hits: 0 };

// Adds up to `count` intervals (no more than MAX_TOTAL in all): the newest go on top, the oldest drawn ones drop off, and
// the counts keep every interval made since the reset.
export function addIntervals(state: RainState, count: number, rng: () => number, n: number, z: number): RainState {
  const make = Math.max(0, Math.min(count, MAX_TOTAL - state.total));
  if (make === 0) return state;
  const made: Interval[] = [];
  for (let i = 0; i < make; i++) made.push(makeInterval(rng, n, z));
  const hits = made.filter(x => x.hit).length;
  return { shown: [...made.reverse(), ...state.shown].slice(0, MAX_SHOWN), total: state.total + make, hits: state.hits + hits };
}

// "真の平均を含んだ区間：累計 187 / 200 本（93.5%）。図は最新の 100 本", or that there are none yet.
export const NO_INTERVALS: Record<Lang, string> = { ja: 'まだ区間がありません', en: 'No intervals yet', zh: '还没有区间' };
export function rainSummary({ shown, total, hits }: RainState, lang: Lang = 'ja') {
  if (total === 0) return NO_INTERVALS[lang];
  const pct = (100 * hits / total).toFixed(1);
  const many = total > shown.length;
  if (lang === 'en') return `Intervals containing the true mean: ${hits} / ${total} in all (${pct}%)${many ? `. The figure shows the newest ${shown.length}` : ''}`;
  if (lang === 'zh') return `包含真实平均的区间：累计 ${hits} / ${total} 个（${pct}%）${many ? `。图中为最新的 ${shown.length} 个` : ''}`;
  return `真の平均を含んだ区間：累計 ${hits} / ${total} 本（${pct}%）${many ? `。図は最新の ${shown.length} 本` : ''}`;
}
