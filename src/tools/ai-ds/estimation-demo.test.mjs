import assert from 'node:assert/strict';
import test from 'node:test';
import { betaMode, estimates, fitK, logChoose, logLik, mle, relBeta, relLik, sci, sciText } from './lesson-demos/stats/estimation-math.ts';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) < tol, `${msg ?? ''} ${a} ≠ ${b}`);

test('likelihood-curve: L(p) = p^k (1 − p)^(n − k), largest at k/n', () => {
  assert.equal(mle(10, 3), 0.3);
  near(Math.exp(logLik(0.3, 10, 3)), 0.3 ** 3 * 0.7 ** 7, 1e-15);
  assert.equal(relLik(0.3, 10, 3), 1);
  for (const p of [0.01, 0.2, 0.29, 0.31, 0.5, 0.99]) assert.ok(relLik(p, 10, 3) < 1);
  near(relLik(0.5, 10, 3), 0.5 ** 10 / (0.3 ** 3 * 0.7 ** 7), 1e-12);
  near(logLik(0.5, 10, 3), 10 * Math.log(0.5), 1e-12);
  // k = 0 and k = n: largest at the edge, nothing NaN.
  assert.equal(relLik(0, 10, 0), 1);
  assert.equal(relLik(1, 10, 10), 1);
  assert.equal(relLik(0, 10, 3), 0);
  assert.ok(Number.isFinite(logLik(0.01, 50, 50)) && Number.isFinite(logLik(0.99, 50, 0)));
});

test('likelihood-curve: the count C(n, k) and the exponent notation', () => {
  near(Math.exp(logChoose(10, 3)), 120, 1e-9);
  near(Math.exp(logChoose(50, 25)), 126410606437752, 1e3);
  assert.equal(logChoose(7, 0), 0);
  near(Math.exp(logLik(0.3, 10, 3) + logChoose(10, 3)), 0.266827932, 1e-9);
  assert.deepEqual(sci(1.2e-9), { mant: '1.2', exp: -9 });
  assert.deepEqual(sci(0.0022235661), { mant: '2.2', exp: -3 });
  assert.deepEqual(sci(9.97e-5), { mant: '1.0', exp: -4 });
  assert.equal(sciText(1.2e-9), '1.2×10^−9');
  assert.equal(sciText(0), '0');
});

test('likelihood-curve:prior: MLE, MAP and the posterior mean', () => {
  const start = estimates(3, 3, 2, 2);
  assert.equal(start.mle, 1);
  near(start.map, 0.8, 1e-12);
  near(start.mean, 5 / 7, 1e-12);
  assert.equal(start.edge, false);
  const flat = estimates(3, 3, 1, 1);
  assert.equal(flat.map, 1);
  near(flat.mean, 0.8, 1e-12);
  assert.equal(flat.edge, true, 'n − k + b = 1: the posterior is largest at 1');
  const zero = estimates(5, 0, 1, 3);
  assert.equal(zero.map, 0);
  assert.equal(zero.edge, true, 'k + a = 1: largest at 0');
  near(estimates(30, 30, 2, 2).map, 0.96875, 1e-12, 'ten times the data');
  for (let n = 1; n <= 50; n++) for (const k of [0, n]) for (const a of [1, 10]) for (const b of [1, 10]) {
    const e = estimates(n, k, a, b);
    assert.ok(e.map >= 0 && e.map <= 1 && Number.isFinite(e.mean));
  }
});

test('likelihood-curve:prior: curves scaled to a maximum of 1', () => {
  assert.equal(betaMode(1, 1), null);
  assert.equal(relBeta(0.3, 1, 1), 1);
  near(betaMode(5, 2), 0.8, 1e-12);
  near(relBeta(0.8, 5, 2), 1, 1e-12);
  assert.ok(relBeta(0.5, 5, 2) < 1);
  assert.equal(relBeta(0, 1, 4), 1, 'Beta(1, 4) is largest at 0');
  assert.equal(relBeta(1, 4, 1), 1);
  assert.equal(relBeta(1, 2, 2), 0);
  assert.equal(fitK(3, 10), 3);
  assert.equal(fitK(5, 2), 2);
});

test('likelihood-curve: C(n, k) exactly, and the likelihood shown as a decimal from 0.001 up', async () => {
  const { choose, plainLik } = await import('./lesson-demos/stats/estimation-math.ts');
  assert.equal(choose(10, 3), 120n);
  assert.equal(choose(50, 25), 126410606437752n);
  assert.equal(choose(50, 22), 88749815264600n, 'not …599 (rounded from logs)');
  assert.equal(choose(50, 27), 108043253365600n);
  assert.equal(choose(50, 28), choose(50, 22));
  assert.equal(choose(50, 29), 67327446062800n);
  assert.equal(choose(7, 0), 1n);
  assert.equal(choose(50, 22).toLocaleString('en-US'), '88,749,815,264,600');
  // every C(n, k) up to n = 50 against Pascal's triangle
  let row = [1n];
  for (let n = 1; n <= 50; n++) {
    row = [1n, ...row.slice(1).map((x, i) => x + row[i]), 1n];
    row.forEach((x, k) => assert.equal(choose(n, k), x, `C(${n}, ${k})`));
  }
  const at = Math.exp(logLik(0.3, 10, 3) + logChoose(10, 3)); // 0.2668…
  assert.ok(plainLik(at));
  assert.equal(at.toFixed(3), '0.267');
  assert.ok(plainLik(0.001) && !plainLik(0.000999));
});
