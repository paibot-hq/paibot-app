import assert from 'node:assert/strict';
import test from 'node:test';
import { ENTROPY_PRESETS, MI_PRESETS, entropies, independent, miText, table } from './lesson-demos/info/entropy-math.ts';

const near = (a, b, tol = 0.0005) => Math.abs(a - b) < tol;
const preset = (list, label) => list.find(p => p.label.startsWith(label)).j;

test('joint-table: the presets', () => {
  const coins = entropies(preset(ENTROPY_PRESETS, '独立'));
  assert.ok(near(coins.hx, 1) && near(coins.hyGx, 1) && near(coins.hxy, 2));
  const same = entropies(preset(ENTROPY_PRESETS, 'Y = X'));
  assert.ok(near(same.hyGx, 0) && near(same.hxy, 1));
  const ad = preset(ENTROPY_PRESETS, '広告');
  assert.deepEqual(table(ad).flat().map(x => Math.round(x * 1e9) / 1e9), [0.5, 0.125, 0.125, 0.25]);
  const e = entropies(ad);
  assert.ok(near(e.hx, 0.954) && near(e.hyGx, 0.796) && Math.abs(e.hxy - 1.75) < 1e-12);
  assert.ok(Math.abs(e.hx + e.hyGx - e.hxy) < 1e-12, 'the chain rule');
  assert.ok(e.hyGx <= e.hy + 1e-12, 'H(Y|X) ≤ H(Y)');
  // At the sliders' 0.01 steps the table drifts from 1/2, 1/8, 1/8, 1/4: why the preset keeps exact values.
  assert.notEqual(entropies({ a: 0.38, b0: 0.2, b1: 0.67 }).hxy.toFixed(3), '1.750');
});

test('joint-table: a row with p(x) = 0 is not defined and weighs 0', () => {
  const e = entropies({ a: 0, b0: 0.3, b1: 0.9 });
  assert.equal(e.rowH[1], null);
  assert.ok(e.rowH[0] > 0);
  assert.ok(near(e.hyGx, e.rowH[0], 1e-12));
  const all = entropies({ a: 1, b0: 1, b1: 0 });
  assert.equal(all.rowH[0], null);
  assert.equal(all.hxy, 0);
  for (const j of [{ a: 0, b0: 0, b1: 0 }, { a: 1, b0: 1, b1: 1 }, { a: NaN, b0: 2, b1: -1 }]) {
    const x = entropies(j);
    for (const v of [x.hx, x.hy, x.hxy, x.hyGx, x.hxGy, x.i]) assert.ok(Number.isFinite(v) && v >= 0);
  }
});

test('venn-band: the presets and the independence rule', () => {
  const coupon = preset(MI_PRESETS, '会員');
  assert.deepEqual(table(coupon).flat().map(x => Math.round(x * 1e9) / 1e9), [0.3, 0.2, 0.1, 0.4]);
  assert.ok(near(entropies(coupon).i, 0.125));
  const same = entropies(preset(MI_PRESETS, 'Y = X'));
  assert.ok(near(same.i, 1) && near(same.hxGy, 0) && near(same.hyGx, 0));
  const ind = preset(MI_PRESETS, '独立');
  assert.ok(independent(ind) && near(entropies(ind).i, 0, 1e-12));
  assert.equal(independent({ a: 0, b0: 0.1, b1: 0.9 }), true, 'X certain');
  assert.equal(independent({ a: 1, b0: 0.1, b1: 0.9 }), true);
  const tiny = { a: 0.5, b0: 0.5, b1: 0.51 };
  assert.equal(independent(tiny), false);
  assert.equal(miText(tiny, entropies(tiny).i), '0.00007');
  assert.equal(miText(coupon, entropies(coupon).i), '0.125');
  assert.equal(miText(ind, 1e-17), '0.000');
});
