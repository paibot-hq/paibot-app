import assert from 'node:assert/strict';
import test from 'node:test';
import { clampUnits, countParams } from './lesson-demos/nn/perceptron-math.ts';

test('param-counter: (n + 1) × m per pair of layers', () => {
  assert.equal(countParams([784, 128, 64, 10]).total, 785 * 128 + 129 * 64 + 65 * 10);
  assert.equal(countParams([784, 128, 64, 10]).total, 109386);
  assert.equal(countParams([100, 10]).total, 1010, 'the lesson\'s example');
  assert.equal(countParams([4, 3]).total, 15, 'the quick check');
  assert.equal(countParams([30, 50, 20, 2]).total, 31 * 50 + 51 * 20 + 21 * 2);
  assert.equal(countParams([784, 128, 64, 10], false).total, 784 * 128 + 128 * 64 + 64 * 10);
  assert.deepEqual(countParams([5]), { pairs: [], total: 0 });
  assert.equal(clampUnits(0), 1); assert.equal(clampUnits(5000), 1024); assert.equal(clampUnits(Number.NaN), 1); assert.equal(clampUnits(12.6), 13);
});
