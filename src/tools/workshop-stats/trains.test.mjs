import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readStats } from './checks.mjs';
import { mean, sd, sum, variance } from './labs/random.ts';
import { DIARY, JUMPY, LINES, STEADY, bellDays, bellShare, hensachi, onTime, share, standard, within } from './labs/trains-math.ts';

const [A, B] = LINES.map(line => line.late);

test('two lines with the same mean', () => {
  assert.deepEqual([mean(A), variance(A), sd(A)], [5, 4, 2]);
  assert.deepEqual([mean(B), variance(B), sd(B)], [5, 36, 6]);
  assert.deepEqual(DIARY.map(d => d.a).sort((a, b) => a - b), [...A]);
  assert.deepEqual(DIARY.map(d => d.b).sort((a, b) => a - b), [...B]);
  assert.deepEqual([onTime(A, 9), onTime(B, 9), onTime(A, 5), onTime(B, 5), onTime(B, 18), onTime(B, 19)], [10, 7, 6, 7, 9, 10]);
  assert.equal(sum(B.filter(v => v >= 10)), 40);
  assert.deepEqual([within(A, 1), within(B, 1)], [8, 9]);
  assert.deepEqual([(9 - 5) ** 2, (19 - 5) ** 2, 10 - onTime(B, 7)], [16, 196, 3]);
});

test('the same distance on average, twice the variance', () => {
  assert.deepEqual([STEADY, JUMPY].map(v => mean(v.map(Math.abs))), [5, 5]);
  assert.deepEqual([STEADY, JUMPY].map(variance), [25, 50]);
  assert.ok(close(sd(JUMPY), 7.1, 0.05));
});

test('the bell: 68% and 95%, and the simulated days come to them', () => {
  assert.ok(close(bellShare(1), 0.6827, 1e-4) && close(bellShare(2), 0.9545, 1e-4));
  const days = bellDays(10000);
  assert.ok(close(share(days, 1), 0.683, 0.005) && close(share(days, 2), 0.954, 0.002));
});

test('the quick checks give what the sums give', () => {
  assert.equal(hensachi((60 - 40) / 10), 70);
  assert.equal(hensachi((85 - 70) / 15), 60);
  assert.ok(close(standard(9, A), 2) && close(standard(9, B), 0.667, 0.001) && close(standard(17, B), 2));
  checkAnswers(readStats('trains'), {
    '1-1': sum(B), '1-2': 10 - onTime(A, 7),
    '2-1': 1 - 5, '2-2': (11 - 5) ** 2, '2-3': variance([1, 1, 5, 5]),
    '3-1': Math.sqrt(9), '3-2': 20 + 4, '3-3': variance([0, 0, -6, 6]),
    '4-2': 30 + 3 * 2, '5-1': standard(17, B), '5-2': hensachi((50 - 60) / 20),
  });
});
