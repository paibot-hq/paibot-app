import assert from 'node:assert/strict';
import test from 'node:test';
import { ENTROPY_PRESETS, MI_PRESETS, cellText, cellsAddUp, chainAddsUp, compareText, entropies, independent, miDigits, miFormulaAddsUp, miText, table } from './lesson-demos/info/entropy-math.ts';

const near = (a, b, tol = 0.0005) => Math.abs(a - b) < tol;
const preset = (list, label) => list.find(p => p.label.ja.startsWith(label)).j;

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

test('joint-table: the lesson\'s own example is the first preset (H(X) = 1, H(Y|X) = 0.5, H(X, Y) = 1.5)', () => {
  assert.equal(ENTROPY_PRESETS[0].label.ja, '本文の例');
  const e = entropies(ENTROPY_PRESETS[0].j);
  assert.ok(near(e.hx, 1, 1e-12) && near(e.hyGx, 0.5, 1e-12) && near(e.hxy, 1.5, 1e-12));
  assert.deepEqual(table(ENTROPY_PRESETS[0].j).flat(), [0.5, 0, 0.25, 0.25]);
});

test('joint-table: "H(Y|X) = H(Y)" only when independent; the difference is the one between the shown numbers', () => {
  // Not independent but within 0.0005: never "=".
  for (const j of [{ a: 0.5, b0: 0.5, b1: 0.48 }, { a: 0.01, b0: 0.01, b1: 0.04 }]) {
    assert.equal(independent(j), false);
    assert.match(compareText(j, entropies(j)), /わずかに小さい（差は 0.001 未満）：独立ではありません/);
  }
  assert.match(compareText({ a: 0.5, b0: 0.5, b1: 0.5 }, entropies({ a: 0.5, b0: 0.5, b1: 0.5 })), /^H\(Y\|X\) = H\(Y\)/);
  // The ad preset: H(Y) 0.954, H(Y|X) 0.796 as shown, so 0.158 (not 0.159 from the unrounded values).
  const ad = preset(ENTROPY_PRESETS, '広告');
  const e = entropies(ad);
  assert.equal(e.hy.toFixed(3), '0.954');
  assert.equal(e.hyGx.toFixed(3), '0.796');
  assert.equal(compareText(ad, e), 'H(Y|X) は H(Y) より 0.158 小さい：X を知ると Y の迷いが減ります。');
  // Over every 0.01 step: "=" exactly when independent, and a stated difference equals the shown H(Y) − H(Y|X).
  for (let a = 0; a <= 100; a += 3) for (let b0 = 0; b0 <= 100; b0 += 3) for (let b1 = 0; b1 <= 100; b1 += 3) {
    const j = { a: a / 100, b0: b0 / 100, b1: b1 / 100 }, x = entropies(j), t = compareText(j, x);
    assert.equal(t.startsWith('H(Y|X) = H(Y)'), independent(j));
    const m = t.match(/より ([0-9.]+) 小さい/);
    if (m) assert.ok(Math.abs(Number(m[1]) - (Number(x.hy.toFixed(3)) - Number(x.hyGx.toFixed(3)))) < 1e-9);
  }
});

test('joint-table: the chain rule with rounded numbers is flagged when it does not add up', () => {
  const j = { a: 0.2, b0: 0.2, b1: 0 }, e = entropies(j);
  assert.deepEqual([e.hx, e.hyGx, e.hxy].map(v => v.toFixed(3)), ['0.722', '0.578', '1.299']);
  assert.equal(chainAddsUp(e), false);
  assert.equal(chainAddsUp(entropies(preset(ENTROPY_PRESETS, '本文'))), true);
});

test('joint-table: the cells are exact at the 0.01 steps (0.485 and 0.015, not 0.48 and 0.01)', () => {
  const j = { a: 0.5, b0: 0, b1: 0.03 };
  assert.deepEqual(table(j).flat().map(cellText), ['0.50', '0.00', '0.485', '0.015']);
  assert.equal(cellText(0.37 * 0.63), '0.2331');
  assert.equal(cellText(0.125), '0.125');
  for (let a = 0; a <= 100; a += 7) for (let b0 = 0; b0 <= 100; b0 += 3) for (let b1 = 0; b1 <= 100; b1 += 3)
    assert.ok(cellsAddUp({ a: a / 100, b0: b0 / 100, b1: b1 / 100 }));
  for (const p of ENTROPY_PRESETS) assert.ok(cellsAddUp(p.j), p.label.ja);
});

test('venn-band: tiny I is never shown as 0.00000, and the formula uses as many digits as I', () => {
  for (const j of [{ a: 0.01, b0: 0.17, b1: 0.18 }, { a: 0.01, b0: 0.5, b1: 0.51 }]) {
    const e = entropies(j);
    assert.ok(e.i > 0 && e.i < 0.000005);
    assert.equal(miText(j, e.i), '0.00001 未満');
  }
  const tiny = { a: 0.5, b0: 0.5, b1: 0.51 }, e = entropies(tiny);
  assert.equal(miDigits(tiny, e.i), 5);
  assert.equal(miDigits(preset(MI_PRESETS, '会員'), 0.1245), 3);
  // 0.10, 0.00, 0.90: 0.469 + 0.436 − 0.516 = 0.389 but I shows 0.390, so the note is shown.
  const j = { a: 0.1, b0: 0, b1: 0.9 }, x = entropies(j);
  assert.deepEqual([x.hx, x.hy, x.hxy].map(v => v.toFixed(3)), ['0.469', '0.436', '0.516']);
  assert.equal(miText(j, x.i), '0.390');
  assert.equal(miFormulaAddsUp(j, x), false);
  const coupon = preset(MI_PRESETS, '会員');
  assert.equal(miFormulaAddsUp(coupon, entropies(coupon)), true);
  assert.equal(entropies(coupon).i.toFixed(4), '0.1245');
});

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;
const KANA = /[\u3040-\u30ff]/;

test('the text helpers in English and Chinese: no Japanese, the same numbers', () => {
  const ad = preset(ENTROPY_PRESETS, '広告'), adE = entropies(ad);
  const ind = preset(ENTROPY_PRESETS, '独立');
  const near = { a: 0.5, b0: 0.5, b1: 0.48 };
  for (const j of [ad, ind, near]) {
    const e = entropies(j);
    assert.ok(!JAPANESE.test(compareText(j, e, 'en')), compareText(j, e, 'en'));
    assert.ok(!KANA.test(compareText(j, e, 'zh')), compareText(j, e, 'zh'));
  }
  assert.equal(compareText(ad, adE, 'ja'), compareText(ad, adE));
  for (const lang of ['en', 'zh']) {
    assert.match(compareText(ad, adE, lang), /0\.158/);
    assert.match(compareText(ind, entropies(ind), lang), /^H\(Y\|X\) = H\(Y\)/);
    assert.match(compareText(near, entropies(near), lang), /0\.001/);
  }
  const tiny = { a: 0.01, b0: 0.17, b1: 0.18 }, ti = entropies(tiny).i;
  assert.equal(miText(tiny, ti, 'ja'), '0.00001 未満');
  for (const lang of ['en', 'zh']) {
    assert.ok(!KANA.test(miText(tiny, ti, lang)) && /0\.00001/.test(miText(tiny, ti, lang)));
    const coupon = preset(MI_PRESETS, '会員');
    assert.equal(miText(coupon, entropies(coupon).i, lang), '0.125');
  }
  assert.ok(!JAPANESE.test(miText(tiny, ti, 'en')));
  for (const p of [...ENTROPY_PRESETS, ...MI_PRESETS]) {
    assert.ok(!JAPANESE.test(p.label.en), p.label.en);
    assert.ok(!KANA.test(p.label.zh), p.label.zh);
  }
});
