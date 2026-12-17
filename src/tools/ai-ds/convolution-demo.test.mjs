import assert from 'node:assert/strict';
import test from 'node:test';
import { FILTERS, INPUT, allZero, convolve, numText, outSize, pad, shiftRight, shiftText, termText, weightText, windowTerms } from './lesson-demos/arch/convolution-math.ts';

test('slide: the output sizes ⌊(H + 2p − K)/s⌋ + 1', () => {
  assert.equal(outSize(6, 0, 3, 1), 4);
  assert.equal(outSize(6, 1, 3, 1), 6);
  assert.equal(outSize(6, 0, 3, 2), 2);
  assert.equal(outSize(6, 1, 3, 2), 3);
  assert.equal(convolve(INPUT, FILTERS.vertical.w, 1, 2).length, 3);
  assert.equal(pad(INPUT, 1).length, 8);
  assert.deepEqual(pad(INPUT, 1)[0], [0, 0, 0, 0, 0, 0, 0, 0]);
});

test('slide: the vertical edge lights up, the horizontal filter does not', () => {
  const v = convolve(INPUT, FILTERS.vertical.w, 0, 1);
  assert.deepEqual(v, Array(4).fill([0, -9, -9, 0]));
  const h = convolve(INPUT, FILTERS.horizontal.w, 0, 1);
  assert.ok(h.flat().every(x => x === 0));
  const b = convolve(INPUT, FILTERS.blur.w, 0, 1);
  assert.deepEqual(b[0], [0, 1, 2, 3], '1/9 × 9 = 1 exactly, no 0.9999');
  const t = windowTerms(INPUT, FILTERS.vertical.w, 0, 1, 0, 1);
  assert.equal(t.terms.length, 9);
  assert.equal(t.sum, -9);
  assert.equal(termText(t.terms[2]), '3×(−1)');
  assert.equal(numText(1 / 3), '0.33');
  assert.equal(numText(-1e-12), '0');
  assert.equal(numText(-9), '−9');
});

test('slide: shifting the input right shifts the output right (stride 1)', () => {
  const x = shiftRight(INPUT);
  assert.deepEqual(x[0], [0, 0, 0, 0, 3, 3]);
  const before = convolve(INPUT, FILTERS.vertical.w, 0, 1), after = convolve(x, FILTERS.vertical.w, 0, 1);
  for (let r = 0; r < 4; r++) for (let c = 1; c < 4; c++) assert.equal(after[r][c], before[r][c - 1]);
  const b2 = convolve(INPUT, FILTERS.vertical.w, 0, 2), a2 = convolve(x, FILTERS.vertical.w, 0, 2);
  assert.notDeepEqual(a2.map(r => r.slice(1)), b2.map(r => r.slice(0, -1)), 'stride 2: not just moved');
});

test('slide: the blur filter is shown as 1/9, so its terms add up as shown', () => {
  assert.equal(weightText(1 / 9), '1/9');
  assert.equal(weightText(-1), '−1');
  const t = windowTerms(INPUT, FILTERS.blur.w, 0, 1, 0, 1);
  assert.deepEqual(t.terms.slice(0, 3).map(termText), ['0×1/9', '0×1/9', '3×1/9']);
  assert.equal(t.sum, 1);
  assert.equal(numText(windowTerms(INPUT, FILTERS.blur.w, 1, 1, 0, 2).sum), '0.67');
});

test('slide: the text under the outputs before and after the shift', () => {
  const pair = (k, p, s) => [convolve(INPUT, FILTERS[k].w, p, s), convolve(shiftRight(INPUT), FILTERS[k].w, p, s), s];
  assert.ok(allZero(convolve(INPUT, FILTERS.horizontal.w, 0, 1)));
  assert.equal(allZero(convolve(INPUT, FILTERS.horizontal.w, 1, 1)), false);
  assert.equal(shiftText(...pair('horizontal', 0, 1)), 'ずらす前と後で出力は同じです（どちらもすべて 0）。');
  assert.match(shiftText(...pair('vertical', 0, 2)), /ずらす前と後で出力は同じです（ストライド 2/);
  assert.match(shiftText(...pair('vertical', 0, 1)), /出力の模様も 1 マス右へずれます/);
  assert.match(shiftText(...pair('blur', 1, 2)), /同じ形でずれるとは限りません/);
});
