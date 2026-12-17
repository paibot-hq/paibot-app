import assert from 'node:assert/strict';
import test from 'node:test';
import { START, X_START, bumpX, unroll } from './lesson-demos/arch/rnn-math.ts';

const near = (a, b, tol = 0.0005) => Math.abs(a - b) < tol;

test('unroll: h_t = tanh(w_x x_t + w_h h_{t−1} + b) from h_0 = 0', () => {
  const r = unroll(START, X_START);
  assert.equal(r.length, 5);
  assert.ok(near(r[0].h, Math.tanh(1)));
  assert.equal(r[0].prev, 0);
  assert.ok(near(r[1].h, Math.tanh(0.5 * Math.tanh(1))));
  assert.ok(r.every((s, i) => i === 0 || s.h < r[i - 1].h), 'the first input fades');
  assert.equal(unroll(START, X_START, 2).length, 2);
  assert.equal(unroll(START, X_START, 0).length, 0);
});

test('unroll: remembering longer with a larger w_h', () => {
  const keep = unroll({ ...START, wh: 0.9 }, X_START), forget = unroll({ ...START, wh: 0.2 }, X_START);
  assert.ok(keep[4].h > 0.3 && forget[4].h < 0.002);
  const big = unroll({ wx: 2, wh: 1.5, b: 1 }, [2, 2, 2, 2, 2]);
  assert.ok(big.every(s => Number.isFinite(s.h) && Math.abs(s.h) < 1), 'tanh stays in (−1, 1)');
});

test('unroll: the inputs move by 0.5 and stop at ±2', () => {
  assert.equal(bumpX(1, 1), 1.5);
  assert.equal(bumpX(2, 1), 2);
  assert.equal(bumpX(-2, -1), -2);
  assert.equal(bumpX(0, -1), -0.5);
});
