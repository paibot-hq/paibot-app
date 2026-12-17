import assert from 'node:assert/strict';
import test from 'node:test';
import { averagePrecision, tpCount } from './lesson-demos/eval/task-metrics-math.ts';

test('ap-ranking: the example, the presets, no TP', () => {
  const T = true, F = false;
  const ex = averagePrecision([T, F, T, T, F, F, T], 5);
  assert.ok(Math.abs(ex.ap - (1 + 2 / 3 + 3 / 4 + 4 / 7) / 5) < 1e-12);
  assert.equal(ex.ap.toFixed(3), '0.598');
  assert.equal(averagePrecision([T, T, T, T, T], 5).ap, 1);
  assert.equal(averagePrecision([T, T], 4).ap, 0.5);
  assert.equal(averagePrecision([F, F], 3).ap, 0);
  assert.equal(tpCount([T, F, T]), 2);
  assert.deepEqual(averagePrecision([F, T], 2).rows.map(r => [r.precision, r.recall]), [[0, 0], [0.5, 0.5]]);
});
