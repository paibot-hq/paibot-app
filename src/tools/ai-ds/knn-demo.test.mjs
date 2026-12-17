import assert from 'node:assert/strict';
import test from 'node:test';
import { candidateProbability, lsh } from './lesson-demos/ml/knn-math.ts';

const r3 = x => x.toFixed(3);

test('lsh-curve: the spec\'s values at θ = 30°, b = 4, L = 3', () => {
  const v = lsh(30, 4, 3);
  assert.equal(r3(v.p), '0.833');
  assert.equal(r3(v.key), '0.482');
  assert.equal(r3(v.candidate), '0.861');
  assert.equal(r3(candidateProbability(90, 4, 3)), '0.176');
});

test('lsh-curve: the ends, and what b and L do', () => {
  for (const [b, L] of [[1, 1], [4, 3], [8, 10], [10, 10]]) {
    assert.equal(candidateProbability(0, b, L), 1);
    assert.equal(candidateProbability(180, b, L), 0);
  }
  assert.ok(candidateProbability(90, 8, 3) < candidateProbability(90, 4, 3), 'more bits: far points drop out');
  assert.ok(candidateProbability(30, 4, 10) > candidateProbability(30, 4, 3), 'more tables: near points are kept');
  for (let t = 0; t < 180; t += 5) assert.ok(candidateProbability(t, 4, 3) >= candidateProbability(t + 5, 4, 3), 'falls with θ');
  assert.ok(Number.isFinite(lsh(NaN, 0, 99).candidate));
});
