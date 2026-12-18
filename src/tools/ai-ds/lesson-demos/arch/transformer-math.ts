// The numbers behind arch/transformer's causal-mask demo (./transformer.tsx), apart so that the tests can check them
// (../../transformer-demo.test.mjs). Scaled attention scores of a five-word sentence; row = query, column = key.

import type { Lang } from '../lang';

// The sentence, one token a column, in each language (the lesson's 「猫が魚を食べた」, "the cat ate the fish", 猫吃了鱼); the
// scores below stay the same whatever the words.
export const WORDS = {
  ja: ['猫', 'が', '魚', 'を', '食べた'],
  en: ['The', 'cat', 'ate', 'a', 'fish'],
  zh: ['猫', '把', '鱼', '吃', '了'],
} as const satisfies Record<Lang, readonly string[]>;
export const SCORES: number[][] = [[2, 1, 0, 0, 3], [1, 2, 0, 3, 0], [0, 1, 2, 0, 3], [1, 0, 1, 2, 2], [0, 3, 1, 1, 2]];
export const SCORE_MIN = -3;
export const SCORE_MAX = 3;

// The cell is hidden by the causal mask: a key after the query (column > row).
export const masked = (row: number, col: number, on: boolean) => on && col > row;

// The row after the mask: −∞ where masked.
export const maskRow = (scores: readonly number[], row: number, on: boolean) => scores.map((s, j) => (masked(row, j, on) ? -Infinity : s));

// Softmax, −∞ giving weight 0 (shifted by the largest score so that nothing overflows).
export function softmax(xs: readonly number[]) {
  const m = Math.max(...xs.filter(Number.isFinite));
  if (!Number.isFinite(m)) return xs.map(() => 0);
  const e = xs.map(x => (Number.isFinite(x) ? Math.exp(x - m) : 0));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map(x => x / s);
}

export const weights = (scores: readonly number[][], on: boolean) => scores.map((r, i) => softmax(maskRow(r, i, on)));

// A score moved by ±0.5, stopping at −3 and 3.
export const bump = (x: number, dir: 1 | -1) => Math.min(SCORE_MAX, Math.max(SCORE_MIN, Math.round((x + dir * 0.5) * 2) / 2));
