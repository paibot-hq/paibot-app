import assert from 'node:assert/strict';
import test from 'node:test';
import { ALPHAS, CRITICAL, cdf, formatP, power, pValue, upperTail, zScore } from './lesson-demos/stats/testing-math.ts';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) < tol, `${msg ?? ''} ${a} ≠ ${b}`);

test('null-tail: p values', () => {
  near(pValue(2, 'two'), 0.0455003, 1e-6, 'two-sided z = 2');
  assert.equal(formatP(pValue(2, 'two')), '0.0455');
  near(pValue(1.96, 'two'), 0.0499958, 1e-6);
  assert.equal(pValue(-2, 'two'), pValue(2, 'two'), 'symmetric');
  near(pValue(2, 'one'), 0.0227501, 1e-6);
  assert.ok(pValue(-1, 'one') > 0.5, 'one-sided, z < 0: above 0.5');
  near(pValue(-1, 'one'), 0.8413447, 1e-6);
  near(pValue(0, 'two'), 1, 1e-6);
  assert.equal(formatP(pValue(4, 'two')), '0.0001 未満');
  assert.equal(formatP(pValue(9, 'two')), '0.0001 未満');
  assert.equal(formatP(pValue(3.9, 'two')), '0.0001 未満', 'p = 0.000096');
  assert.equal(formatP(pValue(3.85, 'two')), '0.0001', 'p = 0.000118');
  assert.ok(Number.isFinite(pValue(800, 'two')) && pValue(800, 'two') >= 0);
});

test('null-tail: the boundaries reject at p < α', () => {
  assert.ok(pValue(CRITICAL.two['0.05'], 'two') < 0.05 && pValue(1.95, 'two') > 0.05);
  assert.ok(pValue(CRITICAL.two['0.01'], 'two') < 0.01 && pValue(2.57, 'two') > 0.01);
  assert.ok(pValue(CRITICAL.one['0.05'], 'one') < 0.05 && pValue(1.64, 'one') > 0.05);
  assert.ok(pValue(2.33, 'one') < 0.01 && pValue(2.32, 'one') > 0.01);
});

test('null-tail: z from the difference, σ and n', () => {
  assert.equal(zScore(4, 6, 9), 2);
  assert.equal(zScore(4, 6, 36), 4, 'n four times: z twice');
  near(zScore(-20, 0.5, 400), -800, 1e-9);
});

test('alpha-beta: β and the power', () => {
  assert.deepEqual(ALPHAS.map(x => x.c), [1.282, 1.645, 2.326, 3.09]);
  for (const { alpha, c } of ALPHAS) near(upperTail(c), alpha, 0.0002 * Math.max(1, alpha * 10), `α ${alpha}`);
  const first = power(0.5, 16, 1.645);
  assert.equal(first.shift, 2);
  near(first.beta, 0.361, 0.0005);
  near(first.power, 0.639, 0.0005);
  const none = power(0, 16, 1.645);
  near(none.power, 0.05, 0.0002, 'd = 0: the power is α');
  const far = power(1.5, 100, 1.645);
  assert.equal(far.shift, 15);
  assert.ok(far.beta < 0.001 && far.power > 0.999);
  assert.ok(power(0.5, 16, 2.326).power < first.power, 'a smaller α: less power');
  assert.ok(power(0.5, 64, 1.645).power > first.power, 'a larger n: more power');
  near(cdf(0), 0.5, 1e-7);
});

test('null-tail: a p that rounds to α reads apart from it', () => {
  assert.equal(formatP(pValue(1.96, 'two'), 0.05), '0.049996', 'two-sided z = 1.96');
  assert.equal(formatP(pValue(-1.96, 'two'), 0.05), '0.049996');
  assert.equal(formatP(pValue(2.576, 'two'), 0.01), '0.009995');
  assert.equal(formatP(pValue(1.645, 'one'), 0.05), '0.04998');
  assert.equal(formatP(pValue(2, 'two'), 0.05), '0.0455', 'otherwise four decimals');
  assert.equal(formatP(pValue(2, 'two'), 0.01), '0.0455');
  assert.equal(formatP(pValue(9, 'two'), 0.05), '0.0001 未満');
  assert.equal(formatP(0.05, 0.05), '0.0500', 'exactly α');
  // whatever z the slider gives (steps of 0.01), the four decimals never read as α unless p is α
  for (const sides of ['two', 'one']) for (const a of [0.05, 0.01]) for (let i = -400; i <= 400; i++) {
    const p = pValue(i / 100, sides), text = formatP(p, a);
    if (text.endsWith('未満')) continue;
    assert.equal(Number(text) < a, p < a, `z = ${i / 100}, ${sides}, α ${a}: ${text}`);
  }
});

test('formatP in en and zh: no Japanese, the same numbers', () => {
  assert.equal(formatP(pValue(4, 'two'), undefined, 'en'), 'below 0.0001');
  assert.equal(formatP(pValue(4, 'two'), undefined, 'zh'), '小于 0.0001');
  assert.equal(formatP(pValue(1.96, 'two'), 0.05, 'en'), '0.049996');
  assert.equal(formatP(pValue(2, 'two'), 0.05, 'zh'), '0.0455');
  for (const lang of ['en', 'zh']) assert.ok(!/[\u3040-\u30ff]/.test(formatP(1e-6, 0.05, lang)));
  assert.ok(!/[\u3400-\u9fff]/.test(formatP(1e-6, 0.05, 'en')));
});
