import assert from 'node:assert/strict';
import test from 'node:test';
import { A_START, B_START, SQUARE, START, canMultiply, expansion, fill, matmul, tensorTimes, thousands } from './lesson-demos/linalg/matrices-math.ts';

test('shape-checker: the starting matrices and C_11', () => {
  assert.deepEqual(START.A, [[2, 1], [0, 3], [-1, 2]]);
  assert.deepEqual(START.B, [[3, -1, 2, 1], [-2, 3, 0, 2]]);
  assert.equal(expansion(START.A, START.B, 0, 0), '2·3 + 1·(−2) = 4');
  assert.equal(matmul(START.A, START.B).length, 3);
  assert.equal(matmul(START.A, START.B)[0].length, 4, '(3, 2)(2, 4) is (3, 4)');
  assert.equal(matmul(START.B, START.A), null, 'BA: 4 ≠ 3');
});

test('shape-checker: refilled by the same rule, wrapping round', () => {
  assert.deepEqual(fill(5, 5, A_START).flat(), [2, 1, 0, 3, -1, 2, 1, -2, 3, 0, 2, 1, 0, 3, -1, 2, 1, -2, 3, 0, 2, 1, 0, 3, -1]);
  assert.deepEqual(fill(1, 1, B_START), [[3]]);
  assert.equal(canMultiply(fill(3, 2, A_START), fill(3, 4, B_START)), false);
  assert.equal(matmul(fill(2, 3, 0), fill(4, 2, 3)), null);
});

test('shape-checker: 例題2, AB ≠ BA', () => {
  assert.deepEqual(matmul(SQUARE.A, SQUARE.B), [[4, 7], [6, -3]]);
  assert.deepEqual(matmul(SQUARE.B, SQUARE.A), [[2, 13], [4, -1]]);
  assert.equal(expansion(SQUARE.A, SQUARE.B, 0, 1), '2·4 + 1·(−1) = 7');
  assert.equal(expansion(SQUARE.B, SQUARE.A, 0, 1), '1·1 + 4·3 = 13');
  assert.equal(expansion([[-1]], [[-2]], 0, 0), '(−1)·(−2) = 2');
  assert.equal(expansion([[1]], [[-2]], 0, 0), '1·(−2) = −2');
});

test('shape-checker: tensor times matrix', () => {
  const r = tensorTimes([16, 64, 256], [256, 32]);
  assert.deepEqual(r.out, [16, 64, 32]);
  assert.equal(thousands(r.count), '32,768');
  assert.equal(tensorTimes([16, 64, 256], [512, 32]), null);
  assert.equal(thousands(32 * 128 * 64), '262,144');
  assert.equal(thousands(5), '5');
});
