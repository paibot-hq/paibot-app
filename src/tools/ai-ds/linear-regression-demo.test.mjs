import assert from 'node:assert/strict';
import test from 'node:test';
import { clampLambda10, lasso, lassoAllZero, lassoZero, ridge } from './lesson-demos/ml/linear-regression-math.ts';

const near = (a, b, tol = 1e-12) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < tol);
const shown = v => v.map(x => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2));

test('shrink-path: λ = 0 gives z for both', () => {
  assert.ok(near(ridge(0), [2.5, -0.8, 1.2]));
  assert.ok(near(lasso(0), [2.5, -0.8, 1.2]));
});

test('shrink-path: the spec\'s values at λ = 1 and 3', () => {
  assert.ok(near(ridge(10), [1.25, -0.4, 0.6]));
  assert.ok(near(lasso(10), [1.5, 0, 0.2]));
  assert.deepEqual(lassoZero(10), [false, true, false]);
  assert.ok(near(ridge(30), [0.625, -0.2, 0.3]));
  assert.deepEqual(shown(ridge(30)), ['0.63', '-0.20', '0.30']);
});

test('shrink-path: Lasso reaches all zeros at exactly λ = 2.5, Ridge never', () => {
  assert.equal(lassoAllZero(24), false);
  assert.deepEqual(lassoZero(24), [false, true, true]);
  assert.equal(lassoAllZero(25), true, '|z₁| = 2.5 ≤ λ = 2.5, decided between integers');
  assert.equal(lassoAllZero(30), true);
  for (let l = 0; l <= 30; l++) assert.ok(ridge(l).every(x => x !== 0));
  assert.ok(lasso(25).every(x => x === 0));
});

test('shrink-path: λ is kept on the 0.1 grid from 0 to 3', () => {
  assert.equal(clampLambda10(-5), 0);
  assert.equal(clampLambda10(99), 30);
  assert.equal(clampLambda10(10.000000001), 10);
  assert.equal(clampLambda10(NaN), 0);
});
