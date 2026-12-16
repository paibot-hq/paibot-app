import assert from 'node:assert/strict';
import test from 'node:test';
import { AR_NOISE, NOISE, PAST, SEASON_ADD, backwardMA, centeredMA, forecast, gapRange, lag, level, maxGap, sales, simulatePast, stationary, trend } from './lesson-demos/stats/time-series-math.ts';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) < tol, `${msg ?? ''} ${a} ≠ ${b}`);

test('decompose: the data', () => {
  assert.equal(SEASON_ADD.reduce((a, b) => a + b, 0), 0);
  assert.deepEqual(sales({ noise: false }).slice(0, 4), [93, 101, 104, 132]);
  assert.equal(NOISE.length, 12);
  const sd = Math.sqrt(NOISE.reduce((a, x) => a + x * x, 0) / NOISE.length);
  assert.ok(sd > 2 && sd < 4, `noise sd ${sd}`);
  assert.deepEqual(sales({ noise: true }), sales({ noise: true }), 'the same every time');
});

test('decompose: the backward moving average lags (k − 1)/2 periods', () => {
  const clean = sales({ noise: false });
  const ma4 = backwardMA(clean, 4);
  assert.deepEqual(ma4.slice(0, 3), [null, null, null]);
  ma4.slice(3).forEach((v, i) => near(v, trend(i + 4) - 4.5, 1e-9, `period ${i + 4}`));
  assert.equal(lag(4), 1.5);
  const ma8 = backwardMA(clean, 8);
  ma8.slice(7).forEach((v, i) => near(v, trend(i + 8) - 10.5, 1e-9));
  // k not a multiple of 4: the season is left.
  const ma3 = backwardMA(clean, 3).slice(2);
  const gaps = ma3.map((v, i) => v - (trend(i + 3) - 3));
  assert.ok(Math.max(...gaps) - Math.min(...gaps) > 5);
  assert.deepEqual(backwardMA(clean, 1), clean);
});

test('decompose:centered: the 2×4 average lies on the trend', () => {
  const cma = centeredMA(sales({ noise: false }));
  assert.deepEqual([cma[0], cma[1], cma[10], cma[11]], [null, null, null, null]);
  near(cma[2], 109, 1e-9, 'period 3');
  cma.slice(2, 10).forEach((v, i) => near(v, trend(i + 3), 1e-9));
  const noisy = maxGap(centeredMA(sales({ noise: true })));
  assert.ok(noisy > 0.1 && noisy < 3, `with noise it wobbles a little (${noisy})`);
  const mult = maxGap(centeredMA(sales({ noise: false, multiplicative: true })));
  near(mult, 0.1875, 1e-9, 'multiplicative: close to the trend, not on it');
});

test('ar1: forecasts and the level μ', () => {
  assert.deepEqual(forecast(0.5, 1, 6).slice(0, 4), [4, 3, 2.5, 2.25]);
  assert.equal(level(0.5, 1), 2);
  assert.equal(level(1, 1), null);
  assert.equal(level(-1.2, 1), null);
  assert.equal(stationary(0.95), true);
  assert.deepEqual(forecast(1, 0, 6), Array(10).fill(6), 'a random walk without drift stays');
  assert.deepEqual(forecast(1, 1, 6), [7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 'with c it moves c a period');
  const osc = forecast(-0.7, 1, 6), mu = level(-0.7, 1);
  assert.ok((osc[0] - mu) * (osc[1] - mu) < 0, 'φ < 0: the forecasts swing about μ');
  assert.ok(Math.abs(osc[9] - mu) < Math.abs(osc[0] - mu));
});

test('ar1: the simulated past ends at x_T, only when |φ| < 1', () => {
  for (const phi of [0.5, 0.9, 0.2, -0.7]) {
    const past = simulatePast(phi, 1, 6, true);
    assert.equal(past.length, PAST);
    assert.equal(past.at(-1), 6);
    assert.ok(past.every(Number.isFinite));
    // built backwards: each value is c + φ × the one after it + a fixed error of sd 1, so no jump into x_T
    for (let j = 1; j < PAST; j++) near(past[PAST - 1 - j], 1 + phi * past[PAST - j] + AR_NOISE[j], 1e-12);
    const errs = past.slice(0, -1).map((v, i) => v - 1 - phi * past[i + 1]);
    assert.ok(Math.max(...errs.map(Math.abs)) < 3.5, `φ ${phi}: no error beyond 3.5σ`);
  }
  // the default (φ = 0.5) and φ = 0.9 stay inside the axis −15..15
  for (const phi of [0.5, 0.9]) assert.ok(simulatePast(phi, 1, 6, true).every(v => Math.abs(v) <= 15), `φ ${phi}`);
  assert.equal(simulatePast(1, 1, 6, true), null);
  assert.equal(simulatePast(-1.05, 1, 6, true), null);
});

test('ar1: without errors, the path that reaches x_T on its way to μ', () => {
  const flat = simulatePast(0.5, 1, 6, false); // μ = 2: x_{T−j} = 2 + 4 / 0.5^j = 6, 10, 18 (off the figure), then nothing
  assert.deepEqual(flat.slice(-3), [18, 10, 6]);
  assert.ok(flat.slice(0, -3).every(v => v === null));
  const slow = simulatePast(0.9, 1, 6, false); // μ = 10, x_T below it
  near(slow.at(-2), 10 - 4 / 0.9, 1e-12);
  for (let i = 0; i < PAST - 1; i++) if (slow[i] !== null && slow[i + 1] !== null) near(slow[i + 1], 1 + 0.9 * slow[i], 1e-9, 'it follows the model');
  const swing = simulatePast(-0.7, 1, 6, false);
  assert.ok((swing.at(-2) - level(-0.7, 1)) * (6 - level(-0.7, 1)) < 0, 'φ < 0: on the other side of μ a period before');
  assert.ok(simulatePast(0.5, 1, 2, false).every(v => v === 2), 'x_T = μ: the line stays at μ');
  assert.ok(simulatePast(0, 1, 6, false).slice(0, -1).every(v => v === null), 'φ = 0: nothing before x_T ≠ c');
});

test('decompose:centered: the backward average of 4 on the multiplicative model', () => {
  const r = gapRange(backwardMA(sales({ noise: false, multiplicative: true }), 4));
  near(r.hi, -4.1625, 1e-9); near(r.lo, -4.7625, 1e-9);
  const add = gapRange(backwardMA(sales({ noise: false }), 4));
  near(add.lo, -4.5, 1e-9); near(add.hi, -4.5, 1e-9);
  assert.equal(gapRange([null, null]), null);
});
