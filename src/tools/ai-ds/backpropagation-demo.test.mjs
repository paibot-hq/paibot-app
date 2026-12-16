import assert from 'node:assert/strict';
import test from 'node:test';
import { backwardSteps, clampV, forward, inputGrads, num } from './lesson-demos/nn/backpropagation-math.ts';

const v = { x: 1, y: 2, z: -3 };
const merged = steps => Object.assign({}, ...steps.map(s => s.grads));

test('graph-walker: L = (x + y) × z', () => {
  const f = forward('basic', v);
  assert.equal(f.L, -9); assert.equal(f.values.a, 3);
  const steps = backwardSteps('basic', v);
  assert.equal(steps.length, 3);
  assert.deepEqual(steps[1].grads, { a: -3, z: 3 });
  assert.deepEqual(merged(steps), { L: 1, a: -3, z: 3, x: -3, y: -3 });
  assert.deepEqual(inputGrads('basic', v), { dx: -3, dy: -3, dz: 3 });
});

test('graph-walker: with the branch, L = (x + y) × z + x × z', () => {
  assert.equal(forward('branch', v).L, -12);
  const g = merged(backwardSteps('branch', v));
  assert.equal(g.x1 + g.x2, -6);
  assert.equal(g.z1 + g.z2, 4);
  assert.deepEqual(inputGrads('branch', v), { dx: -6, dy: -3, dz: 4 });
  // The sums agree with a numerical derivative.
  const L = (x, y, z) => forward('branch', { x, y, z }).L, h = 1e-6;
  for (const [x, y, z] of [[1, 2, -3], [-2.5, 0.5, 4], [0, 0, 0]]) {
    const d = inputGrads('branch', { x, y, z });
    assert.ok(Math.abs((L(x + h, y, z) - L(x - h, y, z)) / (2 * h) - d.dx) < 1e-6);
    assert.ok(Math.abs((L(x, y, z + h) - L(x, y, z - h)) / (2 * h) - d.dz) < 1e-6);
  }
});

test('graph-walker: shown numbers', () => {
  assert.equal(num(-3), '−3'); assert.equal(num(-0), '0'); assert.equal(num(0.1 + 0.2), '0.3');
  assert.equal(clampV(7), 5); assert.equal(clampV(Number.NaN), 0);
  assert.match(backwardSteps('branch', v).at(-1).rule, /∂L\/∂x = −3 \+ \(−3\) = −6、∂L\/∂z = 3 \+ 1 = 4/);
});
