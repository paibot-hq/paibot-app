// The numbers behind data/preprocessing's scaler demo (./preprocessing.tsx), apart so that the tests can check them
// (../../preprocessing-demo.test.mjs).
import type { Lang } from '../lang';

export type Method = 'minmax' | 'standard' | 'robust';
export const METHOD_LABEL: Record<Method, Record<Lang, string>> = {
  minmax: { ja: 'min-max 正規化', en: 'Min-max normalization', zh: 'min-max 归一化' },
  standard: { ja: '標準化（n で割る標準偏差）', en: 'Standardization (std. dev. dividing by n)', zh: '标准化（除以 n 的标准差）' },
  robust: { ja: 'ロバストスケーリング（中央値と四分位範囲）', en: 'Robust scaling (median and IQR)', zh: '稳健缩放（中位数和四分位距）' },
};
export const TRAIN_FIRST = [20, 35, 50, 65] as const; // the first four training values; the fifth is a slider (80-400)

export const mean = (xs: readonly number[]) => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;
// The standard deviation dividing by n.
export function stdPop(xs: readonly number[]) {
  if (!xs.length) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
}
// The p-quantile with linear interpolation between the sorted values (position (n − 1)p, as numpy's default).
export function quantile(xs: readonly number[], p: number) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export interface Fit {
  method: Method; center: number; scale: number;
  min: number; max: number; mean: number; sd: number; median: number; q1: number; q3: number; iqr: number;
}

// The scaler fitted on `xs`: x ↦ (x − center) / scale.
export function fit(xs: readonly number[], method: Method): Fit {
  const min = xs.length ? Math.min(...xs) : 0, max = xs.length ? Math.max(...xs) : 0;
  const m = mean(xs), sd = stdPop(xs), median = quantile(xs, 0.5), q1 = quantile(xs, 0.25), q3 = quantile(xs, 0.75);
  const [center, scale] = method === 'minmax' ? [min, max - min] : method === 'standard' ? [m, sd] : [median, q3 - q1];
  return { method, center, scale, min, max, mean: m, sd, median, q1, q3, iqr: q3 - q1 };
}

// x scaled; 0 when every value is the same (no spread to divide by).
export const transform = (f: Fit, x: number) => (f.scale > 1e-12 ? (x - f.center) / f.scale : 0);

export interface ScalerResult { train: number[]; fit: Fit; scaled: number[]; newScaled: number; inRange: boolean }

// The five training values (the fifth `x5`), and `newX` scaled by them, or by all six when `leak`.
export function scaler(x5: number, newX: number, method: Method, leak: boolean): ScalerResult {
  const train = [...TRAIN_FIRST, x5];
  const f = fit(leak ? [...train, newX] : train, method);
  return {
    train, fit: f, scaled: train.map(x => transform(f, x)), newScaled: transform(f, newX),
    inRange: newX >= Math.min(...train) && newX <= Math.max(...train),
  };
}

// min-max with the leak: the training values' minimum and maximum, and the ones computed with the new value as well (they
// differ only when the new value lies outside the training range).
export function minmaxLeakChange(x5: number, newX: number) {
  const train = [...TRAIN_FIRST, x5];
  const before = fit(train, 'minmax'), after = fit([...train, newX], 'minmax');
  return { minFrom: before.min, minTo: after.min, maxFrom: before.max, maxTo: after.max, changed: before.min !== after.min || before.max !== after.max };
}
