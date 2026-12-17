import assert from 'node:assert/strict';
import test from 'node:test';
import { bestOf, mean, retestScore, settingScores } from './lesson-demos/eval/validation-math.ts';

test('test-peek: the same controls give the same scores, and more settings only add points', () => {
  assert.deepEqual(settingScores(200, 24), settingScores(200, 24));
  const s = settingScores(200, 24);
  assert.equal(s.length, 100);
  for (const x of s) assert.ok(x >= 0 && x <= 1 && Number.isInteger(Math.round(x * 200 * 1e6) / 1e6), 'k / n');
  let last = 0;
  for (let m = 1; m <= 100; m++) { const b = bestOf(s, m).score; assert.ok(b >= last, 'the best never falls as M grows'); last = b; }
  assert.notDeepEqual(settingScores(200, 25), s, 'a new draw');
  assert.notDeepEqual(settingScores(250, 24).slice(0, 5), s.slice(0, 5), 'a new n draws again');
});

test('test-peek: the best of 50 is about 0.86 on 200 cases and 0.82 on 2000; a retest is unbiased', () => {
  const avgBest = (m, n) => { let t = 0; for (let d = 0; d < 200; d++) t += bestOf(settingScores(n, d), m).score; return t / 200; };
  assert.ok(Math.abs(avgBest(50, 200) - 0.86) < 0.01);
  assert.ok(Math.abs(avgBest(50, 2000) - 0.82) < 0.005);
  assert.ok(Math.abs(avgBest(1, 200) - 0.80) < 0.01);
  const r = Array.from({ length: 400 }, (_, k) => retestScore(200, 24, k));
  assert.ok(Math.abs(mean(r) - 0.8) < 0.005);
  const sd = Math.sqrt(mean(r.map(x => (x - mean(r)) ** 2)));
  assert.ok(Math.abs(sd - 0.028) < 0.004, 'sd ≈ 0.028 at n = 200');
  assert.ok(Number.isNaN(mean([])));
  assert.equal(bestOf([0.7, 0.9, 0.9], 3).index, 1, 'the first of equal ones');
});

test('test-peek: the best score and its gap are shown to 3 decimals, the gap as a size with its direction', async () => {
  const { scoreGap } = await import('./lesson-demos/eval/validation-math.ts');
  assert.deepEqual(scoreGap(0.795), { shown: 0.795, gap: 0.005, dir: 'lower' }, 'not "0.80" and "−0.01 lower"');
  assert.deepEqual(scoreGap(0.86), { shown: 0.86, gap: 0.06, dir: 'higher' });
  assert.deepEqual(scoreGap(0.8), { shown: 0.8, gap: 0, dir: 'same' });
  assert.deepEqual(scoreGap(0.8125), { shown: 0.813, gap: 0.013, dir: 'higher' }, 'n = 400: rounded once, then compared');
  // M = 2 on the first draw (n = 200) is the case the review found.
  const b = bestOf(settingScores(200, 24), 2).score;
  assert.equal(b, 0.795);
  assert.equal(scoreGap(b).dir, 'lower');
});
