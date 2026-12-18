// The numbers behind stats/descriptive's box-strip demo (./descriptive.tsx), apart so that the tests can check them
// (../../descriptive-demo.test.mjs).

import type { Lang } from '../lang';

export const LINE_MIN = 0, LINE_MAX = 50;
export const START = [4, 6, 7, 8, 9, 10, 11, 12, 14, 15];
export const PRESETS: readonly { label: Record<Lang, string>; values: readonly number[] }[] = [
  { label: { ja: 'そろった10個', en: '10 even values', zh: '整齐的 10 个' }, values: START },
  { label: { ja: '1つだけ遠くへ', en: 'Just 1 far away', zh: '只有 1 个离得远' }, values: [4, 6, 7, 8, 9, 10, 11, 12, 14, 40] },
  { label: { ja: '右に裾が長い', en: 'Long right tail', zh: '右侧拖尾长' }, values: [2, 3, 3, 4, 4, 5, 6, 8, 12, 20] },
];

// The q-quantile of sorted values: position (n − 1)q from 0, linearly interpolated. 0 for no values.
export function quantile(sorted: readonly number[], q: number) {
  const n = sorted.length;
  if (!n) return 0;
  const pos = (n - 1) * q, lo = Math.floor(pos), hi = Math.min(lo + 1, n - 1);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export interface BoxStats {
  n: number; mean: number; median: number; sd: number; // sd divides by n
  q1: number; q3: number; iqr: number;
  lower: number; upper: number; // Q1 − 1.5·IQR and Q3 + 1.5·IQR
  whiskerLo: number; whiskerHi: number; // the smallest and largest values within the fences
  outlier: boolean[]; // per value, in the order given: beyond a fence (strictly)
  collapsed: boolean; // IQR = 0
}

export function boxStats(values: readonly number[]): BoxStats {
  const n = values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const mean = n ? values.reduce((s, x) => s + x, 0) / n : 0;
  const sd = n ? Math.sqrt(values.reduce((s, x) => s + (x - mean) ** 2, 0) / n) : 0;
  const q1 = quantile(sorted, 0.25), q3 = quantile(sorted, 0.75), median = quantile(sorted, 0.5);
  const iqr = q3 - q1, lower = q1 - 1.5 * iqr, upper = q3 + 1.5 * iqr;
  const inside = sorted.filter(x => x >= lower && x <= upper);
  return {
    n, mean, median, sd, q1, q3, iqr, lower, upper,
    whiskerLo: inside.length ? inside[0] : q1, whiskerHi: inside.length ? inside[inside.length - 1] : q3,
    outlier: values.map(x => x < lower || x > upper),
    collapsed: n > 0 && Math.abs(iqr) < 1e-12,
  };
}

// The level of each value in its stack (0 at the bottom): equal values always stack, and so do values closer than `gap`
// (in the line's units), so that no two dots overlap and each can be grabbed. Lowest free level first, in order of value
// (then of index).
export function stackLevels(values: readonly number[], gap = 0) {
  const order = values.map((v, i) => i).sort((a, b) => values[a] - values[b] || a - b);
  const lastOnLevel: number[] = []; // the largest value placed on each level so far
  const levels = new Array<number>(values.length).fill(0);
  for (const i of order) {
    let level = 0;
    while (level < lastOnLevel.length && (values[i] - lastOnLevel[level] < gap || values[i] === lastOnLevel[level])) level++;
    lastOnLevel[level] = values[i];
    levels[i] = level;
  }
  return levels;
}

// A value moved by a drag: whole numbers, within the line.
export const snapValue = (x: number) => Math.min(LINE_MAX, Math.max(LINE_MIN, Math.round(x)));
