import assert from 'node:assert/strict';
import test from 'node:test';
import { basePoints, cloud, covariance, pcaEig } from './lesson-demos/linalg/eigen-math.ts';

const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;

test('pca-cloud: the base points have covariance I, so S = R diag(s1², s2²) Rᵀ', () => {
  const base = basePoints(160);
  assert.equal(base.length, 160);
  const c = covariance(base);
  assert.ok(near(c.sxx, 1) && near(c.sxy, 0) && near(c.syy, 1));
  assert.deepEqual(basePoints(160), base, 'seeded: the same points every time');
  const { sxx, sxy, syy } = covariance(cloud(base, 35, 1.5, 0.6));
  const e = pcaEig(sxx, sxy, syy);
  assert.ok(near(e.l1, 2.25) && near(e.l2, 0.36), 'eigenvalues 1.50² and 0.60²');
  assert.ok(near(Math.atan2(e.e1[1], e.e1[0]) * 180 / Math.PI, 35, 1e-6), 'the first component lies along the cloud');
  assert.ok(near(100 * e.l1 / (e.l1 + e.l2), 86.2, 0.05), 'share 86.2%');
});

test('pca-cloud: equal spreads have no direction', () => {
  const { sxx, sxy, syy } = covariance(cloud(basePoints(160), 70, 0.9, 0.9));
  const e = pcaEig(sxx, sxy, syy);
  assert.equal(e.e1, null);
  assert.ok(near(e.l1, 0.81) && near(e.l2, 0.81));
  assert.equal(pcaEig(0, 0, 0).e1, null, 'all zero: no NaN, no direction');
  assert.deepEqual(covariance([]), { sxx: 0, sxy: 0, syy: 0 });
  const q = pcaEig(4, 0, 1);
  assert.ok(near(q.l1 / (q.l1 + q.l2), 0.8), 'the lesson\'s check: eigenvalues 4 and 1 → 0.8');
});
