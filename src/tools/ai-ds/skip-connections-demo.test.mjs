import assert from 'node:assert/strict';
import test from 'node:test';
import { A_START, PATHS, exact, factor, product, times, total } from './lesson-demos/arch/skip-connections-math.ts';

const near = (a, b) => Math.abs(a - b) < 1e-12;

test('paths: eight paths whose sum is (1 + a₁)(1 + a₂)(1 + a₃)', () => {
  assert.equal(PATHS.length, 8);
  assert.equal(new Set(PATHS.map(p => p.join())).size, 8);
  assert.ok(near(total(A_START, true), product(A_START)));
  assert.ok(near(product(A_START), 1.1 * 0.8 * 1.05));
  assert.equal(exact(total(A_START, true)), '0.924');
  assert.equal(exact(total(A_START, false)), '−0.001');
  assert.equal(factor(['skip', 'skip', 'skip'], A_START), 1, 'all shortcuts: always 1');
  assert.equal(factor(['F', 'skip', 'F'], A_START), 0.1 * 0.05);
});

test('paths: the bounds', () => {
  assert.equal(total([0, 0, 0], true), 1);
  assert.equal(total([0, 0, 0], false), 0);
  assert.equal(exact(total([-0.5, -0.5, -0.5], true)), '0.125', 'the smallest sum, never 0');
  assert.equal(exact(total([0.5, 0.5, 0.5], true)), '3.375');
  assert.equal(exact(0.05 ** 3), '0.000125');
  assert.equal(exact(-1e-12), '0');
  for (const a of [[-0.5, 0.5, -0.5], [0.05, -0.05, 0.45]]) assert.ok(near(total(a, true), product(a)));
  assert.ok(near(total([0.05, 0, 0], true), 1.05), 'the lesson: F\'s derivative 0.05 with a shortcut → ×1.05');
});

test('paths: a negative factor after × is in brackets', () => {
  assert.equal(times(exact(-0.2), -0.2), '(−0.2)');
  assert.equal(times(exact(-0.001), -0.001), '(−0.001)');
  assert.equal(times(exact(0.05), 0.05), '0.05');
  assert.equal(times(exact(-1e-9), -1e-9), '0', 'no "(0)" for a value shown as 0');
});
