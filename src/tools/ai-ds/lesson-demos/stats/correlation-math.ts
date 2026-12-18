// The numbers behind stats/correlation's demos (./correlation.tsx), apart so that the tests can check them
// (../../correlation-demo.test.mjs).

import type { Lang } from '../lang';

export type Pt = readonly [number, number];

export const RANGE = 10; // x and y both 0-10
export const START: Pt[] = [[1, 2], [2, 2.5], [3, 4], [4, 3.5], [5, 5.5], [6, 5], [7, 7], [8, 7.5]];
export const SCATTER: Pt[] = [[4, 5], [5, 4], [6, 6], [4.5, 6], [5.5, 4.5], [6, 4], [4, 4.5], [9.5, 9.5]];
export const PRESETS: { key: string; label: Record<Lang, string>; points: Pt[] }[] = [
  { key: 'up', label: { ja: '右上がり', en: 'Upward', zh: '向右上升' }, points: START },
  { key: 'down', label: { ja: '右下がり', en: 'Downward', zh: '向右下降' }, points: START.map(([x, y]) => [x, 10 - y] as Pt) },
  { key: 'u', label: { ja: 'U 字', en: 'U shape', zh: 'U 形' }, points: [1, 2, 3, 4, 6, 7, 8, 9].map(x => [x, (x - 5) ** 2 / 2] as Pt) },
  { key: 'scatter', label: { ja: 'ばらばら＋外れ値1つ', en: 'Random + 1 outlier', zh: '杂乱＋1 个离群值' }, points: SCATTER },
];

// A dragged coordinate: 0.1 steps within 0-10.
export const snap = (v: number) => Math.min(RANGE, Math.max(0, Math.round(v * 10) / 10));

export interface CorrStats {
  n: number; mx: number; my: number;
  products: number[]; // (xᵢ − x̄)(yᵢ − ȳ), per point
  blue: number; red: number; // the positive products' sum and the negative ones' (as a positive number)
  sum: number; // Σ products = blue − red
  cov: number; // divided by n
  sx: number; sy: number; // standard deviations, divided by n
  r: number | null; // null when sx or sy is 0
}

export function corrStats(points: readonly Pt[]): CorrStats {
  const n = points.length;
  if (!n) return { n, mx: 0, my: 0, products: [], blue: 0, red: 0, sum: 0, cov: 0, sx: 0, sy: 0, r: null };
  const mx = points.reduce((s, p) => s + p[0], 0) / n, my = points.reduce((s, p) => s + p[1], 0) / n;
  const products = points.map(([x, y]) => (x - mx) * (y - my));
  const blue = products.filter(p => p > 0).reduce((s, p) => s + p, 0);
  const red = -products.filter(p => p < 0).reduce((s, p) => s + p, 0);
  const sum = blue - red, cov = sum / n;
  const sx = Math.sqrt(points.reduce((s, p) => s + (p[0] - mx) ** 2, 0) / n);
  const sy = Math.sqrt(points.reduce((s, p) => s + (p[1] - my) ** 2, 0) / n);
  // Coordinates are on a 0.1 grid, so a spread below 1e-9 is exactly 0 up to rounding.
  const r = sx < 1e-9 || sy < 1e-9 ? null : Math.max(-1, Math.min(1, cov / (sx * sy)));
  return { n, mx, my, products, blue, red, sum, cov, sx, sy, r };
}

// simpson: purchase rates (whole percents) by device, and 1000 people a design, a share of them (tenths) on PC.
export const RATES = { A: { pc: 25, phone: 12 }, B: { pc: 23, phone: 11 } } as const;
export const PEOPLE = 1000;

// Buyers out of 1000 when `tenths`/10 of them see it on PC: whole numbers, so that A and B compare exactly.
export function buyers(rate: { pc: number; phone: number }, tenths: number) {
  const pc = (PEOPLE * tenths) / 10, phone = PEOPLE - pc;
  return (pc * rate.pc + phone * rate.phone) / 100;
}
// The overall purchase rate: rate(PC) × share + rate(phone) × (1 − share).
export const overallRate = (rate: { pc: number; phone: number }, tenths: number) => buyers(rate, tenths) / PEOPLE;
