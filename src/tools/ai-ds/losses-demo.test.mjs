import assert from 'node:assert/strict';
import test from 'node:test';
import { clampPt, contrastiveDiff, contrastiveSame, triplet } from './lesson-demos/nn/losses-math.ts';

test('triplet-plane: the starting points', () => {
  const a = [0, 0], p = [0.6, 0.8], n = [1.2, 0.9];
  const plain = triplet(a, p, n, 1);
  assert.ok(Math.abs(plain.dap - 1) < 1e-12 && Math.abs(plain.dan - 1.5) < 1e-12);
  assert.ok(Math.abs(plain.loss - 0.5) < 1e-12, 'distances: 0.5, red');
  assert.ok(plain.dan < plain.radius);
  const sq = triplet(a, p, n, 1, true);
  assert.equal(sq.loss, 0, 'squared: 0, green');
  assert.ok(Math.abs(sq.radius - Math.SQRT2) < 1e-12 && sq.dan > sq.radius);
  assert.equal(contrastiveSame(1), 0.5);
  assert.equal(contrastiveDiff(1.5, 1), 0);
  assert.equal(contrastiveDiff(0.5, 1), 0.125);
});

test('triplet-plane: the quick check, overlapping points, the edge of the plane', () => {
  assert.equal(triplet([0, 0], [1, 0], [3, 0], 1).loss, 0);
  const same = triplet([0, 0], [0, 0], [0, 0], 1);
  assert.deepEqual([same.dap, same.dan, same.loss, same.radius], [0, 0, 1, 1]);
  assert.equal(contrastiveDiff(0, 1), 0.5);
  assert.equal(triplet([0, 0], [0, 1], [2, 0], 1).loss, 0, 'exactly on the circle: 0');
  assert.deepEqual(clampPt([3, -2.5]), [2, -2]);
});
