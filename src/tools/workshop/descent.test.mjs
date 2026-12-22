import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readWorkshop } from './checks.mjs';
import { descend, gradient, loss, path, slope, slopeOver, train, trainLoss } from './labs/descent-math.ts';

test('the numbers the lessons quote', () => {
  assert.ok(close(loss(5.1), 4.41) && close(loss(4.9), 3.61));
  for (const [h, s] of [[1, 5], [0.5, 4.5], [0.1, 4.1], [0.01, 4.01]]) assert.ok(close(slopeOver(5, h), s, 1e-9), `h = ${h}`);
  assert.deepEqual([5, 4, 3, 2, 1].map(slope), [4, 2, 0, -2, -4]);
  assert.ok(close(loss(5.01) - loss(5), 0.0401));
  assert.ok(close(descend(5, 0.1), 4.6) && close(loss(4.6), 2.56));
  assert.deepEqual(path(5, 1, 3), [5, 1, 5, 1]);
  const away = path(5, 1.1, 5).map(w => Math.abs(w - 3));
  assert.ok(away.every((d, i) => i === 0 || d > away[i - 1]), 'a rate of 1.1 goes away from the bottom');
  assert.ok(path(5, 0.01, 10)[10] > 4.6, 'a rate of 0.01 is still far after 10 steps');
});

test('training on the eight rooms finds y = 2x + 2', () => {
  const zero = { w: 0, b: 0 };
  // The slopes are those of the mean squared error, measured by a small step.
  const h = 1e-6, g = gradient({ w: 1, b: 1 });
  assert.ok(close((trainLoss({ w: 1 + h, b: 1 }) - trainLoss({ w: 1 - h, b: 1 })) / (2 * h), g.w, 1e-4));
  assert.ok(close((trainLoss({ w: 1, b: 1 + h }) - trainLoss({ w: 1, b: 1 - h })) / (2 * h), g.b, 1e-4));
  const ten = train(zero, 10);
  assert.ok(close(trainLoss(ten), 0.31, 0.005) && close(ten.b, 0.77, 0.005));
  const many = train(zero, 500);
  assert.ok(close(many.w, 2, 0.01) && close(many.b, 2, 0.02));
});

test('the quick checks give what the sums give', () => {
  checkAnswers(readWorkshop('descent'), {
    '1-1': loss(5), '2-1': slopeOver(5, 0.5), '2-2': slope(5), '2-3': slope(5) * 0.01,
    '3-1': slope(1), '3-2': slope(10), '4-1': descend(4.6, 0.1), '5-1': 2 * -1.5,
  });
});
