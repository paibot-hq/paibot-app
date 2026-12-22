import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readWorkshop } from './checks.mjs';
import { leastSquares, ROOMS } from './labs/rent-math.ts';
import { FILTERS, NEW_ROOMS, TRIALS, accuracy, difference, errorOn, fit, pValue, precision, recall, seeded, shuffled, standardError, takeTest } from './labs/trust-math.ts';

test('the filter that says 普通 to everything scores higher than the one that finds spam', () => {
  const [lazy, useful] = FILTERS;
  assert.deepEqual([accuracy(lazy), recall(lazy), precision(lazy)], [0.95, 0, null]);
  assert.deepEqual([accuracy(useful), recall(useful), precision(useful)], [0.93, 0.8, 0.4]);
});

test('the more a curve can bend, the better on the rooms it learned, the worse on new ones', () => {
  const line = leastSquares(), one = fit(1);
  for (const area of [18, 40, 60]) assert.ok(close(one(area), line.a * area + line.b, 1e-9));
  const seen = [1, 2, 3, 4, 5, 6, 7].map(d => errorOn(fit(d), ROOMS)), fresh = [1, 2, 3, 4, 5, 6, 7].map(d => errorOn(fit(d), NEW_ROOMS));
  seen.forEach((e, i) => assert.ok(i === 0 || e < seen[i - 1]));
  assert.ok(close(seen[0], 0.158, 0.001) && seen[6] < 1e-12, 'degree 7 goes through all eight');
  assert.ok(close(fresh[0], 0.119, 0.0005) && close(fresh[6], 2.72, 0.005));
  assert.equal(Math.min(...fresh), fresh[0]);
});

test('the scatter of test scores is the standard error', () => {
  const random = seeded(8);
  for (const n of [10, 100, 1000]) {
    const scores = Array.from({ length: 3000 }, () => takeTest(n, random));
    const mean = scores.reduce((s, v) => s + v, 0) / scores.length;
    const spread = Math.sqrt(scores.reduce((s, v) => s + (v - mean) ** 2, 0) / scores.length);
    assert.ok(close(mean, 0.9, 0.005) && close(spread / standardError(0.9, n), 1, 0.05), `n = ${n}`);
    const inside = scores.filter(v => Math.abs(v - 0.9) <= 2 * standardError(0.9, n) + 1e-9).length / scores.length;
    assert.ok(inside > 0.92, `n = ${n}: ${inside} within two standard errors`);
  }
});

test('the A/B test: 29% of chance deals with 100 people each, under 0.1% with 1000', () => {
  assert.ok(TRIALS.every(t => close(difference(t), 0.06)));
  assert.ok(close(pValue(TRIALS[0]), 0.29, 0.005) && pValue(TRIALS[1]) < 0.001);
  const random = seeded(3);
  const often = Array.from({ length: 5000 }, () => shuffled(TRIALS[0], random)).filter(d => Math.abs(d) >= 0.06 - 1e-9).length / 5000;
  assert.ok(close(often, pValue(TRIALS[0]), 0.02), `${often}`);
});

test('the quick checks give what the sums give', () => {
  const useful = FILTERS[1];
  checkAnswers(readWorkshop('trust'), {
    '1-1': 0, '1-2': recall(useful), '1-3': precision(useful), '2-1': Math.round(errorOn(fit(7), ROOMS)),
    '3-2': standardError(0.9, 100), '3-3': 90 - 2 * 3, '4-1': 100 * difference(TRIALS[0]),
  });
});
