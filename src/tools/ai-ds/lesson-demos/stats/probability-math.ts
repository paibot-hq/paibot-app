// The numbers behind stats/probability's demos (./probability.tsx), apart so that the tests can check them
// (../../probability-demo.test.mjs).

import type { Lang } from '../lang';

// joint-table: counts [[phone & bought, phone & not], [PC & bought, PC & not]].
export type Counts = readonly [readonly [number, number], readonly [number, number]];
export const ROWS = ['スマホ', 'PC'] as const;
export const COLS = ['購入', '購入なし'] as const;
// ROWS and COLS as the reader sees them (as in P(purchase | smartphone): lower case in English, the demo capitalizes headings).
export const ROW_LABELS: Record<Lang, readonly string[]> = { ja: ROWS, en: ['smartphone', 'PC'], zh: ['手机', 'PC'] };
export const COL_LABELS: Record<Lang, readonly string[]> = { ja: COLS, en: ['purchase', 'no purchase'], zh: ['购买', '未购买'] };
export const START_COUNTS: Counts = [[15, 35], [5, 45]];
export const INDEPENDENT_COUNTS: Counts = [[10, 40], [10, 40]];
export const MIN_TOTAL = 1, MAX_TOTAL = 200;

export const total = (c: Counts) => c[0][0] + c[0][1] + c[1][0] + c[1][1];
export const rowTotal = (c: Counts, r: number) => c[r][0] + c[r][1];
export const colTotal = (c: Counts, k: number) => c[0][k] + c[1][k];

// One cell up or down by one person, kept at 0 or more and the total within 1-200 (unchanged when that would break).
export function bump(c: Counts, r: number, k: number, by: 1 | -1): Counts {
  const next = c[r][k] + by, sum = total(c) + by;
  if (next < 0 || sum < MIN_TOTAL || sum > MAX_TOTAL) return c;
  return c.map((row, i) => row.map((x, j) => (i === r && j === k ? next : x))) as unknown as Counts;
}

// P(the cell | its row) or P(the cell | its column): numerator and denominator in people; value null when the condition
// has nobody.
export function conditional(c: Counts, r: number, k: number, given: 'row' | 'col') {
  const den = given === 'row' ? rowTotal(c, r) : colTotal(c, k), num = c[r][k];
  return { num, den, value: den ? num / den : null };
}

// Independent exactly when (phone & bought) × total = phone × bought, in whole numbers (no rounding).
export function independent(c: Counts) { return c[0][0] * total(c) === rowTotal(c, 0) * colTotal(c, 0); }

// The decimals to show P(スマホ)P(購入) and P(スマホ, 購入) with: 3, or more when the two are not equal but would read the same
// at 3 (34/100 × 3/100 = 0.0102 against 1/100 = 0.0100). They differ by a multiple of 1/n² ≥ 1/40000, so 6 always tells them apart.
export function independenceDigits(c: Counts) {
  const n = total(c), product = rowTotal(c, 0) * colTotal(c, 0) / (n * n), joint = c[0][0] / n;
  if (independent(c)) return 3;
  for (let d = 3; d < 6; d++) if (product.toFixed(d) !== joint.toFixed(d)) return d;
  return 6;
}

// The icons' grid: 10 a row up to 100 people, 20 a row beyond (so that 200 people stay 10 rows high); each square fills the
// width, between 14 and 26px.
export function iconGrid(n: number, width: number) {
  const cols = n > 100 ? 20 : 10;
  return { cols, c: Math.max(14, Math.min(26, Math.floor(Math.max(200, width) / cols))) };
}

// dice-average: a fair die, or a loaded one (6 half the time, 1-5 a tenth each).
export const MAX_ROLLS = 10000;
export const FACE_PROBS = { fair: [1, 1, 1, 1, 1, 1].map(x => x / 6), loaded: [0.1, 0.1, 0.1, 0.1, 0.1, 0.5] } as const;
export const expected = (loaded: boolean) => (loaded ? FACE_PROBS.loaded : FACE_PROBS.fair).reduce((s, p, i) => s + p * (i + 1), 0);

// The face (1-6) for a uniform u in [0, 1).
export function face(u: number, loaded: boolean) {
  const probs = loaded ? FACE_PROBS.loaded : FACE_PROBS.fair;
  let acc = 0;
  for (let i = 0; i < 6; i++) { acc += probs[i]; if (u < acc) return i + 1; }
  return 6;
}

export interface DiceRecord { averages: number[]; counts: number[]; sum: number; last: number | null }
export const emptyRecord = (): DiceRecord => ({ averages: [], counts: [0, 0, 0, 0, 0, 0], sum: 0, last: null });

// `times` more rolls (no more than the 10000 in all), with the running average after each.
export function roll(record: DiceRecord, times: number, loaded: boolean, random: () => number = Math.random): DiceRecord {
  const room = Math.max(0, Math.min(times, MAX_ROLLS - record.averages.length));
  if (!room) return record;
  const averages = record.averages.slice(), counts = record.counts.slice();
  let sum = record.sum, last = record.last;
  for (let i = 0; i < room; i++) {
    last = face(random(), loaded);
    counts[last - 1]++;
    sum += last;
    averages.push(sum / (averages.length + 1));
  }
  return { averages, counts, sum, last };
}
