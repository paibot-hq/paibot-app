import assert from 'node:assert/strict';
import test from 'node:test';
import { chain, chainText, logPos, sig3, slope } from './lesson-demos/nn/activations-math.ts';

test('derivative-chain: the slopes and their products', () => {
  assert.equal(slope('sigmoid', 0), 0.25);
  assert.equal(chain('sigmoid', 0, 4), 0.25 ** 4);
  assert.equal(chain('sigmoid', 0, 2), 0.0625, 'the quick check');
  assert.equal(chain('tanh', 0, 10), 1);
  assert.equal(slope('tanh', 4).toFixed(4), '0.0013');
  assert.equal(slope('tanh', -4).toFixed(4), '0.0013');
  assert.equal(chain('relu', 1.5, 10), 1);
  assert.equal(chain('relu', -0.1, 3), 0);
  assert.equal(slope('relu', 0), null, 'no derivative at 0');
  assert.equal(chain('relu', 0, 4), null);
});

test('derivative-chain: three significant figures and the log scale', () => {
  assert.equal(sig3(0.25 ** 2), '0.0625', 'the quick check, not 0.063');
  assert.equal(sig3(0.25 ** 3), '0.0156', 'the lesson says 0.25^3 ≈ 0.016');
  assert.equal(sig3(0.25 ** 4), '0.00391');
  assert.equal(sig3(0.25), '0.25');
  assert.equal(sig3(1), '1');
  assert.equal(sig3(0), '0');
  assert.equal(sig3(slope('sigmoid', 2)), '0.105');
  assert.equal(sig3(slope('sigmoid', 1)), '0.197');
  assert.equal(sig3(slope('tanh', 4)), '0.00134');
  assert.equal(sig3(slope('tanh', 4) ** 10), '1.9 × 10⁻²⁹');
  assert.deepEqual(logPos(1), { pos: 1, pinned: false });
  assert.deepEqual(logPos(1e-7), { pos: 0, pinned: false });
  assert.deepEqual(logPos(1e-9), { pos: 0, pinned: true });
  assert.ok(Math.abs(logPos(1e-3).pos - 4 / 7) < 1e-12);
});

test('derivative-chain: the product written out holds as written', () => {
  assert.equal(chainText(0.25, 2), '0.25^2 = 0.0625');
  assert.equal(chainText(0.25, 4), '0.25^4 = 0.00391');
  assert.equal(chainText(0.25, 1), '0.25');
  assert.equal(chainText(1, 10), '1^10 = 1');
  assert.equal(chainText(slope('sigmoid', 2), 4), '0.105^4 ≈ 1.2 × 10⁻⁴');
  assert.equal(chainText(slope('sigmoid', 1), 10), '0.197^10 ≈ 8.6 × 10⁻⁸');
  assert.equal(chainText(slope('tanh', 4), 10), '0.00134^10 ≈ 1.9 × 10⁻²⁹');
});
