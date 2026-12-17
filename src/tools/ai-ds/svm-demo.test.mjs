import assert from 'node:assert/strict';
import test from 'node:test';
import { NEG10, POS10, bestBoundary20, margin, show20 } from './lesson-demos/ml/svm-math.ts';

const neg = [...NEG10], pos = [...POS10];

test('margin-line: the spec\'s numbers', () => {
  const start = margin(neg, pos, 50); // x = 2.5
  assert.equal(start.state, 'ok');
  assert.equal(show20(start.left20), '0.5');
  assert.equal(show20(start.right20), '2.5');
  assert.equal(show20(start.margin20), '0.5');
  assert.equal(start.best, false);
  assert.equal(show20(margin(neg, pos, 60).margin20), '1.0', 'x = 3: the quick check\'s answer 1');
  const best = margin(neg, pos, 70);
  assert.ok(best.best);
  assert.equal(show20(best.margin20), '1.5');
  assert.deepEqual(best.supports, { neg: [1], pos: [0] }, 'support vectors at 2 and 5');
  assert.equal(bestBoundary20(neg, pos), 70);
});

test('margin-line: on a point, and misclassified', () => {
  const on = margin(neg, pos, 40); // x = 2
  assert.equal(on.state, 'onPoint');
  assert.equal(show20(on.margin20), '0.0');
  assert.equal(margin(neg, pos, 30).state, 'misclassified');
  assert.equal(margin(neg, pos, 130).state, 'misclassified');
});

test('margin-line: moving 1 or 6 keeps the best boundary, moving 2 or 5 changes it', () => {
  assert.equal(bestBoundary20([0, 20], pos), 70);
  assert.equal(bestBoundary20(neg, [50, 70]), 70);
  assert.equal(bestBoundary20([10, 25], pos), 75);
  assert.equal(bestBoundary20([10, 21], pos), 71, 'a half step: 3.55');
  assert.equal(show20(71), '3.55');
  assert.equal(bestBoundary20([10, 50], pos), null, 'no hard-margin solution');
  assert.equal(bestBoundary20([10, 60], pos), null);
});

test('margin-line: two nearest points at the same place are both support vectors', () => {
  const m = margin([20, 20], [50, 50], 70);
  assert.ok(m.best);
  assert.deepEqual(m.supports, { neg: [0, 1], pos: [0, 1] });
});
