import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESETS, RATES, SCATTER, START, buyers, corrStats, overallRate, snap } from './lesson-demos/stats/correlation-math.ts';

const near = (a, b, tol) => Math.abs(a - b) <= tol;

test('scatter-drag: the blue minus the red areas are the sum of the products', () => {
  const s = corrStats(START);
  assert.ok(near(s.blue - s.red, s.sum, 1e-9) && near(s.sum, s.products.reduce((a, b) => a + b, 0), 1e-9));
  assert.ok(near(s.cov, 4.125, 1e-9), 'covariance divides by n');
  assert.ok(near(s.r, 0.96, 0.005));
});

test('scatter-drag:presets: the r of each preset', () => {
  const r = key => corrStats(PRESETS.find(p => p.key === key).points).r;
  assert.ok(near(r('up'), 0.96, 0.005) && near(r('down'), -0.96, 0.005));
  assert.equal(Math.abs(r('u')).toFixed(2), '0.00');
  assert.ok(near(r('scatter'), 0.79, 0.005));
  assert.ok(near(corrStats(SCATTER.slice(0, 7)).r, -0.06, 0.005), 'without the outlier');
  // y in 1/100 units: the covariance is 1/100, r unchanged.
  const scaled = corrStats(START.map(([x, y]) => [x, y / 100]));
  assert.ok(near(scaled.cov, corrStats(START).cov / 100, 1e-12) && near(scaled.r, corrStats(START).r, 1e-12));
});

test('scatter-drag: r is undefined when every x (or y) is the same', () => {
  assert.equal(corrStats(START.map(([, y]) => [5.3, y])).r, null);
  assert.equal(corrStats(START.map(([x]) => [x, 0.7])).r, null);
  assert.equal(corrStats([]).r, null);
  assert.equal(snap(10.04), 10);
  assert.equal(snap(-1), 0);
  assert.equal(snap(3.26), 3.3);
});

test('simpson: the overall rates', () => {
  assert.equal(buyers(RATES.A, 2), 146);
  assert.equal(buyers(RATES.B, 8), 206);
  assert.ok(near(overallRate(RATES.A, 5), 0.185, 1e-12) && near(overallRate(RATES.B, 5), 0.17, 1e-12));
  for (let t = 0; t <= 10; t++) assert.ok(buyers(RATES.A, t) > buyers(RATES.B, t), 'with the same mix, A is always ahead');
  assert.equal(buyers(RATES.A, 2), buyers(RATES.B, 3), 'A at 20% and B at 30% tie');
});

test('scatter-drag:presets: the preset labels in en and zh have no Japanese', () => {
  for (const p of PRESETS) {
    assert.ok(p.label.ja && p.label.en && p.label.zh);
    assert.ok(!/[\u3040-\u30ff\u3400-\u9fff]/.test(p.label.en) && !/[\u3040-\u30ff]/.test(p.label.zh));
  }
  assert.equal(PRESETS.find(p => p.key === 'scatter').label.en.includes('1'), true);
});
