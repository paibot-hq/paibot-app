import assert from 'node:assert/strict';
import test from 'node:test';
import { argmaxFirst, num, tdTarget } from './lesson-demos/apps/deep-rl-math.ts';

const start = { r: 1, gamma: 0.9, online: [2, 5, 4], target: [3, 2, 4], terminal: false, q: 3 };

test('td-target: the spec\'s starting values', () => {
  const dqn = tdTarget({ ...start, method: 'dqn' });
  assert.equal(dqn.y, 4.6);
  assert.equal(dqn.chosen, 2, 'the target column\'s max is action 3 (4.0)');
  assert.equal(dqn.error, 1.6);
  assert.equal(dqn.squared, 2.56);
  const double = tdTarget({ ...start, method: 'double' });
  assert.equal(double.y, 2.8, 'the online network picks action 2, valued 2.0 by the target network');
  assert.equal(double.chosen, 1);
  assert.equal(double.chosenIn, 'online');
});

test('td-target: the quick check, terminal, γ = 0, ties', () => {
  assert.equal(tdTarget({ r: 2, gamma: 0.5, online: [0, 0, 0], target: [4, 1, 1], terminal: false, q: 0, method: 'dqn' }).y, 4);
  const end = tdTarget({ ...start, terminal: true, method: 'double' });
  assert.equal(end.y, 1);
  assert.equal(end.chosen, null);
  assert.equal(tdTarget({ ...start, gamma: 0, method: 'dqn' }).y, 1);
  const tie = tdTarget({ ...start, target: [4, 4, 1], method: 'dqn' });
  assert.equal(tie.chosen, 0);
  assert.ok(tie.tied);
  assert.deepEqual(argmaxFirst([5, 5, 5]), { index: 0, tied: true });
  assert.deepEqual(argmaxFirst([1, 3, 2]), { index: 1, tied: false });
  // extremes stay finite
  const big = tdTarget({ r: 5, gamma: 0.99, online: [10, 10, 10], target: [10, -2, -2], terminal: false, q: -3, method: 'double' });
  assert.equal(big.y, 14.9);
  assert.ok(Number.isFinite(big.squared));
});

test('td-target: numbers as shown', () => {
  assert.equal(num(4.6), '4.6');
  assert.equal(num(-0.495), '−0.495');
  assert.equal(num(-0.0001), '0');
  assert.equal(num(10), '10');
});
