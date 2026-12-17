import assert from 'node:assert/strict';
import test from 'node:test';
import { entropy, softTargets } from './lesson-demos/apps/efficiency-math.ts';

test('distill-temperature: the spec\'s numbers', () => {
  assert.deepEqual(softTargets([2, 1, 0], 1).map(x => x.toFixed(3)), ['0.665', '0.245', '0.090']);
  assert.deepEqual(softTargets([2, 1, 0], 2).map(x => x.toFixed(3)), ['0.506', '0.307', '0.186']);
  for (const T of [1, 4.5, 10]) for (const x of softTargets([3, 3, 3], T)) assert.ok(Math.abs(x - 1 / 3) < 1e-12);
  assert.equal(entropy(softTargets([3, 3, 3], 1)).toFixed(3), '1.099');
  const hot = softTargets([5, -3, -3], 1);
  assert.ok(hot.every(Number.isFinite) && hot[0] > 0.999);
  const flat = softTargets([2, 1, 0], 10);
  assert.ok(Math.max(...flat) - Math.min(...flat) < 0.1, 'T = 10: close to 1/3');
  assert.ok(entropy(softTargets([2, 1, 0], 2)) > entropy(softTargets([2, 1, 0], 1)));
});
