import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readStats } from './checks.mjs';
import { mean, sd, sum, variance } from './labs/random.ts';
import { ALL_SUMMER, ANSCOMBE, BILLS, HOURS_SCORES, SQUARE, STUDENTS, SUMMER, cloud, correlation, covariance, xs, ys } from './labs/study-math.ts';

const product = name => { const s = STUDENTS.find(t => t.name === name); return (s.hours - 5) * (s.score - 60); };

test('the eight students: covariance 16, correlation 0.8, whatever the unit', () => {
  assert.deepEqual([mean(xs(HOURS_SCORES)), mean(ys(HOURS_SCORES)), sd(xs(HOURS_SCORES)), sd(ys(HOURS_SCORES))], [5, 60, 2, 10]);
  assert.equal(sum(STUDENTS.map(s => product(s.name))), 128);
  assert.equal(covariance(HOURS_SCORES), 16);
  assert.ok(close(correlation(HOURS_SCORES), 0.8));
  const minutes = HOURS_SCORES.map(([x, y]) => [60 * x, y]);
  assert.ok(close(covariance(minutes), 960) && close(correlation(minutes), 0.8) && close(sd(xs(minutes)), 120));
  assert.ok(STUDENTS.every(s => product(s.name) >= 0), 'nobody goes the other way');
});

test('the dial draws the correlation it says', () => {
  for (const r of [-1, -0.9, 0, 0.3, 0.8, 1]) assert.ok(close(correlation(cloud(r)), r, 1e-9), `${r}`);
});

test('the three traps', () => {
  assert.ok(close(correlation([...SQUARE, [2, 2]]), 0) && close(correlation([...SQUARE, [10, 10]]), 0.93, 0.005));
  assert.ok(close(correlation(BILLS), 0));
  for (const set of ANSCOMBE) {
    assert.equal(set.length, 11);
    assert.ok(close(mean(xs(set)), 9) && close(mean(ys(set)), 7.5, 0.002) && close(correlation(set), 0.816, 0.001));
    // Anscombe's own figures: the sum of squares of x is 110, the line y = 3 + 0.5x, the variance of y about 4.12 (over n − 1).
    assert.ok(close(variance(xs(set)) * 11, 110) && close(covariance(set) / variance(xs(set)), 0.5, 0.001) && close(variance(ys(set)) * 1.1, 4.125, 0.004));
  }
});

test('ice cream and accidents: unrelated on days alike', () => {
  assert.ok(close(correlation(ALL_SUMMER), 0.83, 0.005));
  for (const day of SUMMER) assert.ok(close(correlation(day.points), 0));
});

test('the quick checks give what the sums give', () => {
  checkAnswers(readStats('study'), {
    '1-1': 'Aさん', '2-1': 54 - 60, '2-2': product('G'), '2-3': mean([6, 2, -3, -1]), '3-1': 6 / (3 * 4),
  });
});
