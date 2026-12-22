import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readStats } from './checks.mjs';
import { COMPANIES, FRIENDS, HOUSEHOLDS, HOUSEHOLD_BELOW_MEAN, HOUSEHOLD_MEAN, HOUSEHOLD_MEDIAN, MIXED, PRESIDENT, pull, summary } from './labs/income-math.ts';
import { mean, median, sum } from './labs/random.ts';

const PARTY = [...FRIENDS, PRESIDENT];

test('the party: the mean doubles, the median hardly moves', () => {
  assert.deepEqual(summary(FRIENDS), { mean: 400, median: 400, below: 4 });
  assert.deepEqual(summary(PARTY), { mean: 800, median: 410, below: 9 });
  assert.deepEqual([...MIXED].sort((a, b) => a - b), [...FRIENDS]);
  assert.equal(median([...FRIENDS.slice(0, -1), 5000]), 400);
});

test('the plank balances at the mean', () => {
  for (const last of [100, 500, 1300]) { const v = [200, 300, 400, last], { left, right } = pull(v, mean(v)); assert.ok(close(left, right)); }
  assert.equal(mean([200, 300, 400, 500]), 350);
});

test('household income: the classes agree with the published median and share below the mean', () => {
  assert.ok(close(sum(HOUSEHOLDS), 100, 0.15), 'the published shares add up to 99.9');
  assert.equal(HOUSEHOLDS.indexOf(Math.max(...HOUSEHOLDS)), 2);
  const below = x => sum(HOUSEHOLDS.slice(0, Math.floor(x / 100))) + HOUSEHOLDS[Math.floor(x / 100)] * (x % 100) / 100;
  assert.ok(close(below(HOUSEHOLD_MEDIAN), 50, 1) && close(below(HOUSEHOLD_MEAN), HOUSEHOLD_BELOW_MEAN, 1));
});

test('two companies with a mean of 600', () => {
  assert.deepEqual(COMPANIES.map(c => [mean(c.pay), median(c.pay)]), [[600, 595], [600, 370]]);
});

test('the quick checks give what the sums give', () => {
  assert.equal(mean([200, 300, 360, 2000]), 715);
  assert.equal(mean([3000, 3200, 3400, 3600, 16800]), 6000);
  const R = [280, 300, 330, 350, 390, 410, 430, 480, 900, 2130];
  assert.equal(mean(R), 600);
  checkAnswers(readStats('income'), {
    '1-1': summary(FRIENDS).below, '1-2': mean([300, 400, 800]),
    '2-1': 800 / 4, '2-2': 0 - (-7 - 2),
    '3-1': median([500, 300, 900, 350, 400]), '3-2': median([200, 300, 360, 2000]),
    '4-2': 100 - HOUSEHOLD_BELOW_MEAN,
    '5-1': median(R), '5-3': median([3000, 3200, 3400, 3600, 16800]),
  });
});
