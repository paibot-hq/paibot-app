import assert from 'node:assert/strict';
import test from 'node:test';
import { clampPoint, entropy, leastConfidence, margin, pick, tripletLoss } from './lesson-demos/apps/learning-methods-math.ts';

const close = (a, b, eps = 5e-4) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

test('active-sampling: the spec\'s values and picks', () => {
  const data = { W: [0.48, 0.47, 0.05], X: [0.36, 0.34, 0.30], Y: [0.85, 0.10, 0.05], Z: [0.60, 0.30, 0.10] };
  const want = { W: [0.52, 0.01, 0.857], X: [0.64, 0.02, 1.096], Y: [0.15, 0.75, 0.518], Z: [0.40, 0.30, 0.898] };
  for (const [name, p] of Object.entries(data)) {
    close(leastConfidence(p), want[name][0]);
    close(margin(p), want[name][1]);
    close(entropy(p), want[name][2]);
  }
  const rows = Object.values(data);
  assert.equal(pick('least', rows), 1, 'X');
  assert.equal(pick('margin', rows), 0, 'W');
  assert.equal(pick('entropy', rows), 1, 'X');
  for (const c of ['least', 'margin', 'entropy']) assert.notEqual(pick(c, rows), 2, 'Y is never picked');
});

test('active-sampling: the preset where the three criteria part', () => {
  const rows = [[0.46, 0.40, 0.14], [0.50, 0.26, 0.24], [0.50, 0.50, 0]];
  assert.equal(pick('least', rows), 0, 'R');
  assert.equal(pick('margin', rows), 2, 'T');
  assert.equal(pick('entropy', rows), 1, 'S');
  close(entropy(rows[1]), 1.039);
  close(entropy(rows[0]), 0.999);
  close(entropy(rows[2]), 0.693, 1e-3);
  assert.ok(Number.isFinite(entropy([1, 0, 0])) && entropy([1, 0, 0]) === 0, '0 ln 0 = 0');
  assert.equal(pick('least', []), -1);
});

test('triplet: start, zero loss, α = 0, p on a', () => {
  const a = [0, 0];
  const t = tripletLoss(a, [0.5, 0], [0, 0.6], 0.2);
  close(t.loss, 0.1, 1e-9);
  close(t.radius, 0.7, 1e-9);
  assert.equal(tripletLoss(a, [0.5, 0], [0, 0.7], 0.2).loss, 0, 'n on the circle: 0');
  assert.equal(tripletLoss(a, [0.5, 0], [0, 0.5], 0).loss, 0, 'α = 0, same distance: 0');
  const onA = tripletLoss(a, [0, 0], [0, 0.1], 0.2);
  assert.equal(onA.dp, 0);
  close(onA.radius, 0.2, 1e-12);
  assert.deepEqual(clampPoint([1.7, -3.333]), [1, -1]);
  assert.deepEqual(clampPoint([0.123, 0.456]), [0.12, 0.46]);
});

test('triplet: near the circle the readout gets a third decimal, and a tiny positive loss is "almost on the circle"', async () => {
  const { tripletDisplay } = await import('./lesson-demos/apps/learning-methods-math.ts');
  const a = [0, 0];
  // The review's case: p = (0.5, 0), n = (0.45, 0.53), α = 0.2 → loss ≈ 0.0047, shown as 0.00 with two decimals.
  const t = tripletLoss(a, [0.5, 0], [0.45, 0.53], 0.2);
  assert.ok(t.loss > 0.004 && t.loss < 0.005);
  const d = tripletDisplay(t.dp, t.dn, 0.2, t.loss);
  assert.deepEqual(d, { digits: 3, state: 'inside' });
  assert.equal(t.loss.toFixed(3), '0.005');
  assert.equal(t.dn.toFixed(3), '0.695');
  // Far from the circle: two decimals as before.
  const s = tripletLoss(a, [0.5, 0], [0, 0.6], 0.2);
  assert.deepEqual(tripletDisplay(s.dp, s.dn, 0.2, s.loss), { digits: 2, state: 'inside' });
  const o = tripletLoss(a, [0.5, 0], [0, 1], 0.2);
  assert.deepEqual(tripletDisplay(o.dp, o.dn, 0.2, o.loss), { digits: 2, state: 'outside' });
  const on = tripletLoss(a, [0.5, 0], [0, 0.7], 0.2);
  assert.deepEqual(tripletDisplay(on.dp, on.dn, 0.2, on.loss), { digits: 3, state: 'on' });
  assert.equal(tripletDisplay(0.5, 0.6998, 0.2, 0.0002).state, 'near');
});
