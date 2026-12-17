import assert from 'node:assert/strict';
import test from 'node:test';
import { allSplits, bestThresholds, fractionText, roundFraction, split, thresholds } from './lesson-demos/ml/trees-ensembles-math.ts';

test('split-picker: the parent has G = 0.5', () => {
  assert.equal(roundFraction(split(6.5).parent.gini), '0.500');
});

test('split-picker: ΔG at every threshold, as in the spec', () => {
  assert.deepEqual(thresholds(), [1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5, 10.5, 11.5]);
  assert.deepEqual(allSplits().map(s => roundFraction(s.gain)),
    ['0.045', '0.100', '0.167', '0.250', '0.129', '0.222', '0.129', '0.063', '0.019', '0.000', '0.045']);
  const [s55, s75] = [split(5.5), split(7.5)];
  assert.equal(s55.gain.num * s75.gain.den, s75.gain.num * s55.gain.den, '5.5 and 7.5 are equal');
});

test('split-picker: 6.5, the best 4.5 and the zero at 10.5', () => {
  const s = split(6.5);
  assert.equal(roundFraction(s.left.gini), '0.278');
  assert.equal(roundFraction(s.right.gini), '0.278');
  assert.equal(roundFraction(s.gain), '0.222');
  const b = split(4.5);
  assert.deepEqual([b.left.a, b.left.b, b.right.a, b.right.b], [4, 0, 2, 6]);
  assert.equal(roundFraction(b.left.gini), '0.000');
  assert.equal(roundFraction(b.right.gini), '0.375');
  assert.equal(roundFraction(b.weighted), '0.250');
  assert.equal(roundFraction(b.gain), '0.250');
  assert.deepEqual(bestThresholds(), [4.5]);
  assert.equal(split(10.5).gain.num, 0);
  assert.equal(split(1.5).left.n, 1);
  assert.equal(split(11.5).right.n, 1);
});

test('split-picker: rounding from the fraction, and never below 0', () => {
  assert.equal(roundFraction({ num: 1, den: 16 }), '0.063');
  assert.equal(roundFraction({ num: -1, den: 1000 }), '0.000');
  assert.equal(roundFraction({ num: 0, den: 7 }), '0.000');
  assert.equal(roundFraction({ num: 1, den: 0 }), '0.000');
});

test('split-picker: ΔG = G_parent − weighted adds up as shown (8.5: 0.500 − 0.4375 = 0.0625)', () => {
  const s = split(8.5);
  assert.equal(fractionText(s.weighted), '0.4375');
  assert.equal(fractionText(s.gain), '0.0625');
  assert.equal(fractionText(s.left.gini), '0.469', '15/32 needs 5 decimals, so 3');
  for (const x of allSplits()) {
    const [p, w, g] = [x.parent.gini, x.weighted, x.gain].map(q => Number(fractionText(q)));
    assert.ok(Math.abs(p - w - g) < 1e-9, `threshold ${x.threshold}`);
  }
});
