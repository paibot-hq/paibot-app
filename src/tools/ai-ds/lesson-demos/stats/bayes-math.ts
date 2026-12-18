// The numbers behind stats/bayes's demos (./bayes.tsx), apart so that the tests can check them (../../bayes-demo.test.mjs).

import type { Lang } from '../lang';

// population-grid: 1000 people. The prevalence is kept in per mille (5-500, so the sick are a whole number), the
// sensitivity and the false-positive rate in whole percents, so that the counts below are exact fractions.
export const PEOPLE = 1000;
export const MAX_ROUNDS = 5;
export interface Setting { prev: number; sens: number; fpr: number } // ‰, %, %
export const RARE: Setting = { prev: 20, sens: 90, fpr: 5 };
export const EPIDEMIC: Setting = { prev: 200, sens: 90, fpr: 5 };

// P(sick | positive k times in a row), each test independent given the condition: the posterior of one test is the prior
// of the next. null when nobody would test positive.
export function posterior(s: Setting, k = 1) {
  const sick = (s.prev / 1000) * (s.sens / 100) ** k, healthy = (1 - s.prev / 1000) * (s.fpr / 100) ** k;
  return sick + healthy > 0 ? sick / (sick + healthy) : null;
}

// A count as the fraction num/den of people (den a power of 100), and its whole-number rounding for the grid.
export interface Count { num: number; den: number }
export const value = (c: Count) => c.num / c.den;
export const isWhole = (c: Count) => c.num % c.den === 0;
export const rounded = (c: Count) => Math.floor((2 * c.num + c.den) / (2 * c.den)); // half up, in whole numbers
// "18" when whole; otherwise "約 4.5" (to two decimals, without trailing zeros).
const ABOUT: Record<Lang, string> = { ja: '約', en: 'about', zh: '约' };
export function showCount(c: Count, lang: Lang = 'ja') {
  if (isWhole(c)) return String(c.num / c.den);
  return `${ABOUT[lang]} ${Number(value(c).toFixed(2))}`;
}

// The expected people who tested positive k times in a row (k = 0: everyone, by condition).
export function counts(s: Setting, k: number) {
  const den = 100 ** k;
  const sick: Count = { num: s.prev * s.sens ** k, den };
  const healthy: Count = { num: (PEOPLE - s.prev) * s.fpr ** k, den };
  const positive: Count = { num: sick.num + healthy.num, den };
  return { sick, healthy, positive };
}

// naive-words: word counts in the training mail, and the class priors.
export const WORDS = ['当選', '無料', '会議', '請求書'] as const;
export const CLASSES: readonly { name: string; prior: number; counts: readonly number[] }[] = [
  { name: 'スパム', prior: 0.3, counts: [8, 6, 0, 2] },
  { name: '非スパム', prior: 0.7, counts: [1, 2, 9, 8] },
];
export const START_WORDS = [true, true, false, false];
// What the reader sees for WORDS and CLASSES' names (the same order), by language.
export const WORD_LABELS: Record<Lang, readonly string[]> = {
  ja: WORDS, en: ['winner', 'free', 'meeting', 'invoice'], zh: ['中奖', '免费', '会议', '发票'],
};
export const CLASS_LABELS: Record<Lang, readonly string[]> = {
  ja: CLASSES.map(c => c.name), en: ['Spam', 'Not spam'], zh: ['垃圾邮件', '非垃圾邮件'],
};

// For each class: P(word | class) of the words in the mail ((count + 1)/(total + 4) with Laplace smoothing), the score
// prior × product, and the posterior (score ÷ the scores' sum; null when both scores are 0).
export function naiveBayes(inMail: readonly boolean[], smooth: boolean) {
  const vocab = WORDS.length;
  const classes = CLASSES.map(c => {
    const sum = c.counts.reduce((a, b) => a + b, 0);
    const likes = WORDS.map((word, i) => ({ word, i, num: c.counts[i] + (smooth ? 1 : 0), den: sum + (smooth ? vocab : 0) }))
      .filter(({ i }) => inMail[i]).map(l => ({ ...l, p: l.num / l.den }));
    const score = likes.reduce((acc, l) => acc * l.p, c.prior);
    return { name: c.name, prior: c.prior, total: sum, likes, score, zeroWords: likes.filter(l => l.num === 0).map(l => l.word) };
  });
  const sum = classes.reduce((a, c) => a + c.score, 0);
  return classes.map(c => ({ ...c, posterior: sum > 0 ? c.score / sum : null }));
}
