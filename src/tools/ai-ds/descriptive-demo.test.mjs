import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESETS, boxStats, quantile, snapValue, stackLevels } from './lesson-demos/stats/descriptive-math.ts';

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

test('box-strip: quartiles at (n − 1)q, linearly interpolated', () => {
  assert.equal(quantile([], 0.5), 0);
  assert.equal(quantile([7], 0.25), 7);
  const s = boxStats(PRESETS[0].values);
  assert.ok(near(s.q1, 7.25) && near(s.q3, 11.75) && near(s.median, 9.5) && near(s.mean, 9.6));
  assert.ok(near(s.sd, 3.3226495, 1e-6), 'sd divides by n');
  assert.equal(s.outlier.some(Boolean), false);
});

test('box-strip: the presets of the spec', () => {
  const far = boxStats(PRESETS[1].values);
  assert.ok(near(far.q1, 7.25) && near(far.q3, 11.75) && near(far.iqr, 4.5) && near(far.upper, 18.5));
  assert.deepEqual(far.outlier, [false, false, false, false, false, false, false, false, false, true], '40 is red');
  assert.equal(far.whiskerHi, 14);
  assert.ok(near(far.median, 9.5) && near(far.mean, 12.1), 'the mean moves, the median does not');
  const skew = boxStats(PRESETS[2].values);
  assert.ok(near(skew.upper, 13.875));
  assert.deepEqual(PRESETS[2].values.filter((_, i) => skew.outlier[i]), [20]);
});

test('box-strip: a point exactly on a fence is not an outlier; IQR = 0 collapses the fences onto Q1', () => {
  const onFence = boxStats([4, 6, 7, 8, 9, 10, 11, 12, 14, 18]);
  // Q1 = 7.25, Q3 = 11.75, upper fence 18.5: 18 is inside; and 19 just outside.
  assert.equal(onFence.outlier.some(Boolean), false);
  const exact = boxStats([0, 1, 1, 1, 1, 1, 1, 1, 1, 2]);
  assert.ok(exact.collapsed && near(exact.lower, 1) && near(exact.upper, 1));
  assert.deepEqual(exact.outlier, [true, false, false, false, false, false, false, false, false, true]);
  const same = boxStats(Array(10).fill(10));
  assert.ok(same.collapsed && same.outlier.every(x => !x) && same.sd === 0);
  const nineAndOne = boxStats([...Array(9).fill(10), 11]);
  assert.ok(nineAndOne.collapsed && nineAndOne.outlier[9], 'one apart by 1 is red');
  const empty = boxStats([]);
  assert.ok(Number.isFinite(empty.mean) && Number.isFinite(empty.sd));
});

test('box-strip: stacks and snapping', () => {
  assert.deepEqual(stackLevels([3, 5, 3, 3, 5]), [0, 0, 1, 2, 1]);
  // Closer than the gap stacks as well, so that no two dots overlap.
  assert.deepEqual(stackLevels([4, 6, 7, 8, 9], 2.3), [0, 1, 0, 2, 1]);
  assert.deepEqual(stackLevels([10, 1, 20], 2.3), [0, 0, 0]);
  assert.equal(snapValue(12.4), 12);
  assert.equal(snapValue(-3), 0);
  assert.equal(snapValue(51), 50);
});

test('box-strip: the preset labels in en and zh have no Japanese', () => {
  assert.equal(PRESETS[0].label.ja, 'そろった10個');
  for (const p of PRESETS) {
    assert.ok(p.label.en && p.label.zh);
    assert.ok(!/[\u3040-\u30ff\u3400-\u9fff]/.test(p.label.en) && !/[\u3040-\u30ff]/.test(p.label.zh));
  }
  assert.ok(PRESETS[0].label.en.includes('10') && PRESETS[0].label.zh.includes('10'));
});
