import assert from 'node:assert/strict';
import test from 'node:test';
import { gridPoints, perf, randomPoints, summary } from './lesson-demos/nn/hyperparameters-math.ts';

test('grid-vs-random: the points and how many values of x they try', () => {
  assert.deepEqual(gridPoints(9).map(p => p[0]).filter((x, i, a) => a.indexOf(x) === i), [1 / 6, 0.5, 5 / 6]);
  for (const t of [4, 9, 16, 25]) {
    assert.equal(summary(gridPoints(t)).distinctX, Math.sqrt(t));
    assert.equal(summary(randomPoints(t, 1)).distinctX, t);
    for (const [x, y] of randomPoints(t, 7)) assert.ok(x >= 0 && x < 1 && y >= 0 && y < 1);
  }
  assert.deepEqual(randomPoints(9, 1), randomPoints(9, 1), 'a fixed seed');
  assert.ok(Math.abs(perf(0.43, 0) - 1) < 1e-12 && Math.abs(perf(0.43, 1) - 1.02) < 1e-12);
  assert.ok(summary(randomPoints(9, 1)).bestPerf > summary(gridPoints(9)).bestPerf, 'the first draw shows random ahead');
  assert.deepEqual(summary([]), { distinctX: 0, best: -1, bestPerf: 0 });
});
