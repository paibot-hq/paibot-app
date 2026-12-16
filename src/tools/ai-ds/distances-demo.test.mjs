import assert from 'node:assert/strict';
import test from 'node:test';
import { A_POINT, B_POINT, correlate, ellipsePoint, euclid, mahalanobis, normalPairs } from './lesson-demos/linalg/distances-math.ts';

const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;

test('mahalanobis-ellipse: the numbers the spec quotes', () => {
  assert.equal(euclid(...A_POINT).toFixed(2), '2.12');
  assert.equal(euclid(...B_POINT).toFixed(2), '2.12');
  assert.equal(mahalanobis(...A_POINT, 0.8).toFixed(2), '1.58');
  assert.equal(mahalanobis(...B_POINT, 0.8).toFixed(2), '4.74');
  assert.equal(mahalanobis(0, 0, 0.8), 0, 'P at the origin');
  assert.ok(near(mahalanobis(3, 4, 0), 5), 'ρ = 0: the same as the Euclidean distance (the lesson\'s check)');
  assert.ok(near(mahalanobis(2, 0, 0), euclid(2, 0)));
});

test('mahalanobis-ellipse: the ellipses are at distance c, ρ clamped to ±0.9', () => {
  for (const rho of [-0.9, -0.3, 0, 0.8]) for (const c of [1, 2, 3]) for (const t of [0, 1, 2.5, 4]) {
    const [x, y] = ellipsePoint(c, rho, t);
    assert.ok(near(mahalanobis(x, y, rho), c, 1e-9));
  }
  assert.ok(Number.isFinite(mahalanobis(1, 1, 1)), '|ρ| = 1 is clamped, no division by 0');
  assert.ok(Number.isFinite(mahalanobis(1, -1, -5)));
  assert.ok(Number.isFinite(mahalanobis(1, -1, NaN)));
});

test('mahalanobis-ellipse: one seeded cloud, moved with ρ', () => {
  const z = normalPairs(200);
  assert.equal(z.length, 200);
  assert.deepEqual(normalPairs(200), z, 'the same pairs every time');
  assert.deepEqual(correlate(z[0], 0), [z[0][0], z[0][1]]);
  const a = correlate(z[5], 0.5), b = correlate(z[5], 0.55);
  assert.equal(a[0], b[0], 'x stays');
  assert.ok(Math.abs(a[1] - b[1]) < 1, 'y moves a little');
  const r = (rho) => {
    const pts = z.map(p => correlate(p, rho)), n = pts.length;
    const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
    return sxy / Math.sqrt(sxx * syy);
  };
  assert.ok(Math.abs(r(0.8) - 0.8) < 0.1, 'the sample correlation is near ρ');
});
