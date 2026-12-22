// The numbers behind business/value-creation's demos (./value-creation.tsx), apart so that the tests can check them
// (../../value-creation-demo.test.mjs).
import type { Lang } from '../lang';

// roi-calc: yearly cost and effect (profit before the cost), and the initial cost, all in 万円.
export const ROI_INITIAL = { cost: 600, effect: 750, initial: 1000 } as const;
export const ROI_PRESETS: readonly { label: Record<Lang, string>; cost: number; effect: number; initial: number }[] = [
  { label: { ja: '本文の例（費用600・効果750）', en: 'Example from the text (cost ¥6M, benefit ¥7.5M)', zh: '正文的例子（成本 600、效果 750）' }, cost: 600, effect: 750, initial: 1000 },
  { label: { ja: '赤字の例（費用500・効果450）', en: 'A loss (cost ¥5M, benefit ¥4.5M)', zh: '亏损的例子（成本 500、效果 450）' }, cost: 500, effect: 450, initial: 1000 },
  { label: { ja: '回収2.5年の例（初期1000、費用600、効果1000）', en: 'Payback in 2.5 years (initial ¥10M, cost ¥6M, benefit ¥10M)', zh: '2.5 年收回的例子（初期 1000、成本 600、效果 1000）' }, cost: 600, effect: 1000, initial: 1000 },
];

export type Payback = { kind: 'never' } | { kind: 'none' } | { kind: 'over20' } | { kind: 'years'; years: number };

export function roi(cost: number, effect: number, initial: number) {
  const profit = effect - cost;
  const roiPct = cost > 0 ? (profit / cost) * 100 : 0;
  const ratioPct = cost > 0 ? (effect / cost) * 100 : 0;
  let payback: Payback;
  if (profit <= 0) payback = { kind: 'never' };
  else if (initial <= 0) payback = { kind: 'none' };
  else if (initial / profit > 20) payback = { kind: 'over20' };
  else payback = { kind: 'years', years: initial / profit };
  return { profit, roiPct, ratioPct, payback };
}

// novelty: the made-up lift (%) over the control on day t after launch, settling at 5%.
export const LONG_RUN = 5;
export const lift = (t: number) => LONG_RUN + 25 * Math.exp(-t / 7);
const average = (from: number, to: number) => { // days from..to, both included
  let s = 0;
  for (let t = from; t <= to; t++) s += lift(t);
  return s / (to - from + 1);
};
// The average of days 0..7w−1, and of the last week of them (days 7(w−1)..7w−1).
export const periodAverage = (weeks: number) => average(0, 7 * weeks - 1);
export const lastWeekAverage = (weeks: number) => average(7 * (weeks - 1), 7 * weeks - 1);
// Settled: the last week within 0.5 points of the long-run effect.
export const settled = (weeks: number) => lastWeekAverage(weeks) - LONG_RUN <= 0.5;
