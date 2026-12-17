import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMPLE, PRESET_ITEMS, areaUnder, aucPairs, rocAt, rocPoints } from './lesson-demos/eval/roc-auc-math.ts';

test('roc-builder: the example has AUC 10/12, and the curve has the same area', () => {
  const a = aucPairs(EXAMPLE);
  assert.deepEqual([a.above, a.ties, a.total], [10, 0, 12]);
  assert.ok(Math.abs(a.auc - 10 / 12) < 1e-12);
  assert.ok(Math.abs(areaUnder(rocPoints(EXAMPLE)) - 10 / 12) < 1e-12);
  const pts = rocPoints(EXAMPLE);
  assert.deepEqual(pts[0], { fpr: 0, tpr: 0 });
  assert.deepEqual(pts.at(-1), { fpr: 1, tpr: 1 });
});

test('roc-builder: the presets and ties', () => {
  assert.equal(aucPairs(PRESET_ITEMS.separate).auc, 1);
  assert.equal(aucPairs(PRESET_ITEMS.reverse).auc, 0);
  const tied = aucPairs(PRESET_ITEMS.tied);
  assert.deepEqual([tied.above, tied.ties, tied.auc], [0, 12, 0.5]);
  assert.deepEqual(rocPoints(PRESET_ITEMS.tied), [{ fpr: 0, tpr: 0 }, { fpr: 1, tpr: 1 }], 'one diagonal step');
  // A positive and a negative tied at one score: one diagonal step, counted half.
  const mixed = [{ pos: true, s: 80 }, { pos: true, s: 50 }, { pos: false, s: 50 }, { pos: false, s: 20 }];
  assert.equal(aucPairs(mixed).auc, (3 + 0.5) / 4);
  assert.ok(Math.abs(areaUnder(rocPoints(mixed)) - 3.5 / 4) < 1e-12);
});

test('roc-builder: the threshold point', () => {
  assert.deepEqual([rocAt(EXAMPLE, 105).fpr, rocAt(EXAMPLE, 105).tpr], [0, 0]);
  assert.deepEqual([rocAt(EXAMPLE, 96).fpr, rocAt(EXAMPLE, 96).tpr], [0, 0], 'above the highest score');
  assert.deepEqual([rocAt(EXAMPLE, 10).fpr, rocAt(EXAMPLE, 10).tpr], [1, 1], 'at the lowest score');
  const half = rocAt(EXAMPLE, 50);
  assert.deepEqual([half.tp, half.fp, half.fn, half.tn], [2, 1, 1, 3]);
});
