import assert from 'node:assert/strict';
import test from 'node:test';
import { INIT1, INIT2, POINTS, assign, emptyClusters, randomInit, runToEnd, start, step } from './lesson-demos/ml/clustering-math.ts';

const seq = s => s.history.map(h => h.sse.toFixed(3));

test('kmeans-steps: 初期値1, one step at a time', () => {
  let s = start(INIT1);
  assert.equal(s.assignment, null);
  s = step(s); assert.equal(s.next, 'update');
  s = step(s); s = step(s); s = step(s);
  assert.deepEqual(seq(s), ['83.100', '19.278', '8.306', '4.958']);
  assert.equal(s.converged, false);
  s = step(s);
  assert.equal(s.converged, true, 'the next assignment changes nothing');
  assert.equal(s.history.length, 4);
  assert.equal(step(s), s);
});

test('kmeans-steps: 初期値2 stops at a local solution', () => {
  const s = runToEnd(start(INIT2));
  assert.deepEqual(seq(s), ['76.600', '65.455']);
  assert.ok(s.converged);
  assert.deepEqual(emptyClusters(s.assignment), []);
});

test('kmeans-steps: SSE never rises, for any three data points as the start', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const init = randomInit(seed);
    assert.equal(new Set(init.map(p => p.join())).size, 3, 'three different points');
    assert.deepEqual(randomInit(seed), init, 'seeded');
    const s = runToEnd(start(init));
    assert.ok(s.converged);
    for (let i = 1; i < s.history.length; i++) assert.ok(s.history[i].sse <= s.history[i - 1].sse + 1e-9);
    assert.ok(Number(s.history.at(-1).sse.toFixed(3)) >= 4.958);
  }
});

test('kmeans-steps: a tie goes to the lower number; an empty cluster keeps its centroid', () => {
  assert.deepEqual(assign([[0, 0]], [[1, 0], [-1, 0], [0, 1]]), [0]);
  let s = start([[1, 1], [100, 100], [2, 1.2]]);
  s = step(s);
  assert.deepEqual(emptyClusters(s.assignment), [1]);
  s = step(s);
  assert.deepEqual(s.centroids[1], [100, 100]);
  assert.equal(POINTS.length, 12);
});
