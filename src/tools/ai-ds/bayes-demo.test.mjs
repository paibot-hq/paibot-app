import assert from 'node:assert/strict';
import test from 'node:test';
import { EPIDEMIC, RARE, counts, isWhole, naiveBayes, posterior, rounded, showCount } from './lesson-demos/stats/bayes-math.ts';

const near = (a, b, tol) => Math.abs(a - b) <= tol;

test('population-grid: 18 of 67, and 180 of 220 in an epidemic', () => {
  const c = counts(RARE, 1);
  assert.deepEqual([showCount(c.sick), showCount(c.healthy), showCount(c.positive)], ['18', '49', '67']);
  assert.equal((posterior(RARE) * 100).toFixed(1), '26.9');
  const e = counts(EPIDEMIC, 1);
  assert.deepEqual([showCount(e.sick), showCount(e.positive)], ['180', '220']);
  assert.equal((posterior(EPIDEMIC) * 100).toFixed(1), '81.8');
  // 0.5%, 90%: 4.5 people — "約", and the grid rounds it.
  const half = counts({ prev: 5, sens: 90, fpr: 5 }, 1);
  assert.equal(isWhole(half.sick), false);
  assert.equal(showCount(half.sick), '約 4.5');
  assert.equal(rounded(half.sick), 5);
  assert.equal(counts({ prev: 20, sens: 90, fpr: 0 }, 1).healthy.num, 0, 'no false positives');
});

test('population-grid:retest: the posterior becomes the prior', () => {
  assert.equal((posterior(RARE, 2) * 100).toFixed(1), '86.9');
  assert.equal((posterior(RARE, 3) * 100).toFixed(1), '99.2');
  const p1 = posterior(RARE);
  assert.ok(near(posterior(RARE, 2), 0.9 * p1 / (0.9 * p1 + 0.05 * (1 - p1)), 1e-12));
  const c = counts(RARE, 2);
  assert.deepEqual([showCount(c.sick), showCount(c.healthy)], ['約 16.2', '約 2.45']);
  assert.deepEqual([rounded(c.sick), rounded(c.healthy)], [16, 2]);
  const c5 = counts({ prev: 500, sens: 99, fpr: 20 }, 5);
  assert.ok(Number.isSafeInteger(c5.sick.num) && Number.isSafeInteger(c5.sick.den), 'five rounds stay exact');
});

test('naive-words: smoothing keeps an unseen word from zeroing the score', () => {
  const start = naiveBayes([true, true, false, false], false);
  assert.ok(near(start[0].posterior, 0.94, 0.005));
  const meeting = naiveBayes([true, true, true, false], false);
  assert.equal(meeting[0].score, 0);
  assert.deepEqual(meeting[0].zeroWords, ['会議']);
  const smoothed = naiveBayes([true, true, true, false], true);
  assert.ok(smoothed[0].score > 0 && smoothed[0].likes[0].num === 9 && smoothed[0].likes[0].den === 20);
  const none = naiveBayes([false, false, false, false], false);
  assert.ok(near(none[0].posterior, 0.3, 1e-12) && near(none[1].posterior, 0.7, 1e-12), 'no words: the priors');
});
