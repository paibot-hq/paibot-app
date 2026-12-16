import assert from 'node:assert/strict';
import test from 'node:test';
import { START, clipSegment, diverged, eta, grad, isZero, loss, run, step } from './lesson-demos/linalg/gradients-math.ts';

const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;

test('contour-steps: the lesson\'s step from (4, 1) with η = 0.1', () => {
  const w = step([4, 1], 2);
  assert.ok(near(w[0], 3.8) && near(w[1], 0.2));
  assert.equal(loss([4, 1]), 9);
  assert.ok(near(loss(w), 3.52));
  assert.deepEqual(grad(START), [-8, 16]);
  assert.equal(eta(10), 0.5, 'k = 10 is η = 0.5 exactly');
});

test('contour-steps: slow, zigzag and diverging runs', () => {
  const slow = run([START], 0, 2, 10);
  assert.equal(slow.diverged, false);
  assert.ok(loss(slow.path.at(-1)) < loss(START));
  const zig = run([START], 0, 9, 10);
  assert.equal(zig.diverged, false);
  assert.ok(zig.path.slice(1, 4).every((w, i, a) => i === 0 || Math.sign(w[1] + 1) !== Math.sign(a[i - 1][1] + 1)), 'w₂ crosses −1 every step');
  const blow = run([START], 0, 11, 10);
  assert.equal(blow.diverged, true);
  assert.equal(blow.t, 7, 'η = 0.55 leaves 3× the range on the 7th step');
  assert.equal(blow.path.length, 8, 'and stops there');
  const half = run([START], 0, 10, 10);
  assert.equal(half.diverged, false, 'η = 0.5 does not diverge');
  assert.ok(near(Math.abs(half.path.at(-1)[1] + 1), 4), 'w₂ swings by the same amount');
  assert.ok(near(half.path.at(-1)[0], 3), 'w₁ lands on 3 at once');
});

test('contour-steps: the minimum, the edge, no NaN', () => {
  assert.ok(isZero(grad([3, -1])));
  assert.deepEqual(step([3, -1], 12), [3, -1]);
  assert.equal(diverged([NaN, 0]), true);
  assert.equal(diverged([8, 4]), false);
  assert.equal(diverged([18.1, 0]), true);
  const tip = clipSegment([7, 0], [10, 0], -2, 8, -5, 4);
  assert.deepEqual(tip, [8, 0]);
  assert.deepEqual(clipSegment([0, 0], [1, 1], -2, 8, -5, 4), [1, 1]);
  const r = run([START], 0, 5, 200);
  assert.ok(loss(r.path.at(-1)) < 0.001, 'η = 0.25 gets within L < 0.001');
});

test('contour-steps: with η = 0.55 the point leaves the figure before it is judged diverged', async () => {
  const { RANGE, START, run } = await import('./lesson-demos/linalg/gradients-math.ts');
  const one = run([START], 0, 11, 1);
  assert.equal(one.diverged, false);
  const w = one.path.at(-1);
  assert.ok(w[1] < RANGE.w2[0], 'w₂ below the figure');
  assert.equal(w[1].toFixed(2), '-5.80');
  // below η = 0.5 a point started anywhere in the figure stays in it
  for (const k of [1, 5, 9]) for (const from of [[-2, -5], [8, 4], [-2, 4], [8, -5]]) {
    const r = run([from], 0, k, 30);
    assert.ok(r.path.every(([a, b]) => a >= RANGE.w1[0] && a <= RANGE.w1[1] && b >= RANGE.w2[0] - 1e-9 && b <= RANGE.w2[1]), `k ${k} from ${from}`);
  }
});
