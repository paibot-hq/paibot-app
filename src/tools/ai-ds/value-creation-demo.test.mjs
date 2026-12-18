import assert from 'node:assert/strict';
import test from 'node:test';
import { ROI_PRESETS, lastWeekAverage, periodAverage, roi, settled } from './lesson-demos/business/value-creation-math.ts';

test('roi-calc: ROI, the ratio and the payback', () => {
  const r = roi(600, 750, 1000);
  assert.equal(r.roiPct.toFixed(1), '25.0');
  assert.equal(r.ratioPct.toFixed(1), '125.0');
  assert.equal(r.payback.kind, 'years');
  assert.equal(r.payback.years.toFixed(1), '6.7');
  assert.equal(roi(600, 1000, 1000).payback.years, 2.5);
  assert.equal(roi(250, 300, 0).roiPct.toFixed(1), '20.0', 'the lesson\'s check');
  assert.equal(roi(500, 450, 1000).roiPct.toFixed(1), '-10.0');
  assert.equal(roi(500, 450, 1000).payback.kind, 'never');
  assert.equal(roi(600, 600, 1000).payback.kind, 'never', 'no yearly profit');
  assert.equal(roi(600, 650, 1100).payback.kind, 'over20');
  assert.equal(roi(600, 750, 0).payback.kind, 'none');
});

test('novelty: the averages of the made-up lift', () => {
  assert.deepEqual([1, 2, 4, 8].map(w => periodAverage(w).toFixed(1)), ['22.0', '16.6', '11.6', '8.4']);
  assert.deepEqual([1, 2, 4, 8].map(w => lastWeekAverage(w).toFixed(1)), ['22.0', '11.2', '5.8', '5.0']);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(settled), [false, false, false, false, true, true, true, true], 'settled from week 5');
});

test('roi-calc: the presets in English and Chinese keep the numbers', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  for (const p of ROI_PRESETS) {
    assert.ok(!cjk.test(p.label.en) && !kana.test(p.label.zh), `${p.label.en} / ${p.label.zh}`);
    // The yen amounts: 万円 in Japanese and Chinese, millions of yen in English.
    for (const n of [p.cost, p.effect]) {
      assert.ok(p.label.ja.includes(String(n)) && p.label.zh.includes(String(n)), `${p.label.zh}: ${n}`);
      assert.ok(p.label.en.includes(`¥${n / 100}M`), `${p.label.en}: ${n}`);
    }
  }
});
