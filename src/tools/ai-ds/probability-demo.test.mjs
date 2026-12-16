import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INDEPENDENT_COUNTS, MAX_ROLLS, START_COUNTS, bump, conditional, emptyRecord, expected, face, independent, roll, total,
} from './lesson-demos/stats/probability-math.ts';

test('joint-table: the two conditionals share the numerator', () => {
  assert.deepEqual(conditional(START_COUNTS, 0, 0, 'row'), { num: 15, den: 50, value: 0.3 });
  assert.deepEqual(conditional(START_COUNTS, 0, 0, 'col'), { num: 15, den: 20, value: 0.75 });
  assert.equal(independent(START_COUNTS), false);
  assert.equal(independent(INDEPENDENT_COUNTS), true);
  assert.equal(conditional([[0, 0], [5, 5]], 0, 0, 'row').value, null, 'nobody in the condition');
});

test('joint-table: counts stay at 0 or more, the total within 1-200', () => {
  assert.equal(bump([[0, 1], [0, 0]], 0, 0, -1)[0][0], 0);
  const one = [[0, 1], [0, 0]];
  assert.equal(bump(one, 0, 1, -1), one, 'the total cannot drop to 0');
  const full = [[50, 50], [50, 50]];
  assert.equal(bump(full, 1, 1, 1), full, 'nor pass 200');
  assert.equal(total(bump(START_COUNTS, 1, 0, 1)), 101);
});

test('dice-average: faces, expected values and the 10000 cap', () => {
  assert.equal(expected(false), 3.5);
  assert.ok(Math.abs(expected(true) - 4.5) < 1e-12);
  assert.deepEqual([0, 0.17, 0.5, 0.999].map(u => face(u, false)), [1, 2, 4, 6]);
  assert.deepEqual([0.05, 0.45, 0.5, 0.99].map(u => face(u, true)), [1, 5, 6, 6]);
  let rec = roll(emptyRecord(), 3, false, (() => { const us = [0, 0.5, 0.99]; let i = 0; return () => us[i++]; })());
  assert.deepEqual(rec.averages, [1, 2.5, 11 / 3]);
  assert.equal(rec.last, 6);
  rec = roll(emptyRecord(), 12000, false, () => 0.3);
  assert.equal(rec.averages.length, MAX_ROLLS);
  assert.equal(roll(rec, 1, false), rec);
});
