import assert from 'node:assert/strict';
import test from 'node:test';
import { CLOUD, S, covariance, eigSym, makeCloud, projectedVariance, snapPhi } from './lesson-demos/ml/dimensionality-reduction-math.ts';

const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;

test('project-cloud: sixty points whose covariance is exactly S', () => {
  assert.equal(CLOUD.length, 60);
  const c = covariance(CLOUD);
  assert.ok(near(c[0], 7) && near(c[1], 2) && near(c[2], 4));
  assert.deepEqual(makeCloud(), CLOUD, 'seeded');
  const mx = CLOUD.reduce((s, p) => s + p[0], 0) / 60;
  assert.ok(near(mx, 0), 'centred');
});

test('project-cloud: eigenvalues 8 and 3 along (2, 1)', () => {
  const e = eigSym(S);
  assert.ok(near(e.l1, 8) && near(e.l2, 3));
  assert.ok(near(e.angle, Math.atan2(1, 2) * 180 / Math.PI));
  assert.equal(e.angle.toFixed(2), '26.57');
});

test('project-cloud: the spec\'s values, and the total is always tr S', () => {
  const at = phi => { const v = projectedVariance(phi); return [v.along.toFixed(3), v.across.toFixed(3)]; };
  assert.deepEqual(at(0), ['7.000', '4.000']);
  assert.deepEqual(at(90), ['4.000', '7.000']);
  assert.deepEqual(at(eigSym(S).angle), ['8.000', '3.000']);
  assert.deepEqual(at(eigSym(S).angle + 90), ['3.000', '8.000']);
  for (let phi = 0; phi <= 180; phi += 7.5) {
    const v = projectedVariance(phi);
    assert.ok(near(v.along + v.across, 11));
    // The same from the points themselves.
    const t = phi * Math.PI / 180, data = CLOUD.reduce((s, [x, y]) => s + (x * Math.cos(t) + y * Math.sin(t)) ** 2, 0) / 60;
    assert.ok(near(data, v.along, 1e-9));
  }
});

test('project-cloud: within 0.5° it snaps onto a principal direction', () => {
  assert.equal(snapPhi(26.5).on, 1);
  assert.equal(snapPhi(27).on, 1);
  assert.equal(snapPhi(26).on, null);
  assert.equal(snapPhi(116.5).on, 2);
  assert.equal(snapPhi(90).phi, 90);
  assert.equal(snapPhi(180).phi, 180);
  assert.equal(snapPhi(26.5).phi, eigSym(S).angle);
});
