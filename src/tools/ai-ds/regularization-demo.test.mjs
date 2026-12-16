import assert from 'node:assert/strict';
import test from 'node:test';
import { NOISE, earlyStop, trainLoss, valLosses, valSmooth } from './lesson-demos/nn/regularization-math.ts';

test('early-stopping: the curves', () => {
  let best = 1;
  for (let e = 1; e <= 100; e++) if (valSmooth(e) < valSmooth(best)) best = e;
  assert.equal(best, 29, 'the smooth validation loss is smallest at 29');
  assert.equal(NOISE.length, 100);
  for (const x of NOISE) assert.ok(x >= -1 && x <= 1);
  for (const [big, w] of [[false, 0.01], [true, 0.04]]) valLosses(big).forEach((v, i) => assert.ok(Math.abs(v - valSmooth(i + 1)) <= w + 1e-12));
  assert.ok(trainLoss(100) < trainLoss(1));
});

test('early-stopping: where it stops and what it keeps', () => {
  const small = valLosses(false);
  assert.deepEqual(earlyStop(small, 5), { stop: 34, best: 29 });
  for (let p = 1; p <= 20; p++) for (const big of [false, true]) {
    const r = earlyStop(valLosses(big), p);
    assert.ok(r.stop === null || r.best <= r.stop, 'the best is never after the stop');
    if (r.stop !== null) assert.equal(r.stop - r.best, p, 'patience epochs without improvement');
  }
  assert.ok(earlyStop(valLosses(true), 1).stop < earlyStop(small, 5).stop, 'a large swing and a small patience stop early');
  assert.deepEqual(earlyStop([3, 2, 1], 2), { stop: null, best: 3 }, 'to the end');
});
