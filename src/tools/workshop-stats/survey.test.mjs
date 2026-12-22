import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readStats } from './checks.mjs';
import { seeded, sum } from './labs/random.ts';
import { DIGEST, RATING, TRUTH, covers, hundredSurveys, interval, standardError, surveys } from './labs/survey-math.ts';

// The exact chance of each number of yeses out of 100.
const chance = (() => { let p = 0.4 ** 100; return Array.from({ length: 101 }, (_, k) => { const at = p; p *= (100 - k) / (k + 1) * (0.6 / 0.4); return at; }); })();

test('surveys of a hundred: about 95% within 10 points, and as many intervals hold the truth', () => {
  assert.ok(close(sum(chance), 1, 1e-9));
  assert.ok(close(sum(chance.slice(50, 71)), 0.968, 0.001));
  assert.ok(close(sum(chance.filter((_, k) => covers(k, 100))), 0.958, 0.001));
  const missed = hundredSurveys().filter(yes => !covers(yes, 100)).length;
  assert.ok(missed >= 1 && missed <= 9, `${missed}`);
  const shares = surveys(seeded(1), 4000, 100).map(v => v / 100);
  assert.ok(close(sum(shares) / 4000, TRUTH, 0.005));
});

test('four times the people, half the error', () => {
  assert.ok(close(standardError(TRUTH, 100), 0.049, 0.0005) && close(standardError(TRUTH, 2400), 0.01));
  assert.ok(close(standardError(TRUTH, 25) / standardError(TRUTH, 100), 2) && close(standardError(TRUTH, 100) / standardError(TRUTH, 400), 2));
  const { from, to, margin } = interval(63, 100);
  assert.ok(close(from, 0.533, 0.0005) && close(to, 0.727, 0.0005) && close(margin, 0.097, 0.0005) && close(margin / 2, 0.048, 0.0005));
});

test('the real surveys: the ballots and the ratings', () => {
  const total = 2_376_523; // with the ballots for the other candidates
  assert.equal(Math.round(100 * DIGEST.landon / total), DIGEST.landonPoll);
  assert.equal(Math.round(100 * DIGEST.roosevelt / total), DIGEST.rooseveltPoll);
  const margin = 2 * standardError(RATING.rating, RATING.households);
  assert.ok(close(margin, 0.0115, 0.0001) && (100 * margin).toFixed(1) === '1.2');
});

test('the quick checks give what the sums give', () => {
  checkAnswers(readStats('survey'), {
    '1-3': 58, '2-2': 200 * 0.95, '2-3': 46 - 40, '3-1': 5 / 2, '3-2': standardError(0.5, 100), '4-1': 50 + 2 * 2, '4-2': 200 * 0.05,
  });
});
