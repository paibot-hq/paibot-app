// The numbers behind eval/validation's test-peek demo (./validation.tsx), apart so that the tests can check them
// (../../validation-demo.test.mjs). Every setting's true accuracy is 0.80; its score on n test cases is Bin(n, 0.8) / n,
// drawn from a seeded generator so that the same controls give the same picture (on the server and in the browser).

export const TRUE_ACC = 0.8;
export const M_MAX = 100;

// mulberry32: a small seeded generator of numbers in [0, 1).
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A seed made of several integers (the draw, n, which retest), so that each stream is its own.
export function mix(...parts: number[]) {
  let h = 2166136261;
  for (const p of parts) {
    h = Math.imul(h ^ (p >>> 0), 16777619);
    h ^= h >>> 13;
  }
  return h >>> 0;
}

// One setting's score: how many of n cases a 0.8-accurate model gets right, over n.
export function drawScore(n: number, next: () => number, p = TRUE_ACC) {
  if (!(n > 0)) return p;
  let k = 0;
  for (let i = 0; i < n; i++) if (next() < p) k++;
  return k / n;
}

// The scores of settings 1..M_MAX on the same test data of n cases. Setting i's score does not depend on M: more settings
// only add points to the right, so the best score never falls as M grows.
export function settingScores(n: number, draw: number, count = M_MAX) {
  const next = rng(mix(draw, n, 1));
  return Array.from({ length: count }, () => drawScore(n, next));
}

// The chosen setting measured again on new test data of n cases: the k-th retest (k = 0, 1, ...).
export function retestScore(n: number, draw: number, k: number) {
  return drawScore(n, rng(mix(draw, n, 2, k)));
}

// The setting with the best score among the first M (the first of equal ones), and that score.
export function bestOf(scores: readonly number[], m: number) {
  let index = 0;
  const count = Math.max(1, Math.min(m, scores.length));
  for (let i = 1; i < count; i++) if (scores[i] > scores[index]) index = i;
  return { index, score: scores[index] ?? TRUE_ACC };
}

export const mean = (xs: readonly number[]) => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN;
