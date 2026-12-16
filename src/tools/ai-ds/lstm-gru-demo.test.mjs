import assert from 'node:assert/strict';
import test from 'node:test';
import { angle, angleBetween, clipByNorm, clipByValue, norm } from './lesson-demos/arch/lstm-gru-math.ts';

const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;

test('clip: the lesson\'s (9, 12) with θ = 5', () => {
  assert.equal(norm([9, 12]), 15);
  const c = clipByNorm([9, 12], 5);
  assert.ok(c.clipped && near(c.scale, 1 / 3) && c.scale.toFixed(2) === '0.33');
  assert.ok(near(c.g[0], 3) && near(c.g[1], 4));
  assert.ok(near(angle(c.g), angle([9, 12])), 'the direction is kept');
  const v = clipByValue([9, 12], 5);
  assert.deepEqual(v.g, [5, 5]);
  assert.ok(near(angle(v.g), 45) && near(angleBetween([9, 12], v.g), 53.130102354 - 45, 1e-6), 'element by element turns it');
});

test('clip: under the threshold, zero, the edge', () => {
  const small = clipByNorm([0.3, 0.4], 1);
  assert.equal(small.clipped, false);
  assert.deepEqual(small.g, [0.3, 0.4], 'the lesson\'s check: unchanged');
  const zero = clipByNorm([0, 0], 5);
  assert.equal(zero.clipped, false);
  assert.deepEqual(zero.g, [0, 0]);
  assert.equal(angle([0, 0]), null);
  assert.equal(angleBetween([0, 0], [1, 0]), 0);
  assert.equal(clipByNorm([3, 4], 5).clipped, false, '‖g‖ = θ: unchanged');
  assert.ok(near(angleBetween([-15, 1], [-15, -1]), 2 * Math.atan2(1, 15) * 180 / Math.PI), 'across ±180°');
  assert.deepEqual(clipByValue([-15, 3], 10).g, [-10, 3]);
});
