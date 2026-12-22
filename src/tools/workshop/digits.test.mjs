import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkAnswers, close, readWorkshop } from './checks.mjs';
import { DETECTORS, DETECTOR_B, TEST_IMAGES, TINY, dot, multiply, rasterize, readDigit, relu, runTiny, slopesTiny, stepTiny } from './labs/digits-math.ts';

const net = JSON.parse(readFileSync(new URL('./labs/digits-net.json', import.meta.url), 'utf8'));

test('the network: 1,810 weights, reads the samples, misreads the twelve it is said to', () => {
  assert.equal(net.w1.flat().length, 1536);
  assert.equal(net.w1.flat().length + net.b1.length + net.w2.flat().length + net.b2.length, 1810);
  assert.deepEqual(net.samples.map(pixels => readDigit(net, pixels).digit), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (const { pixels, answer, said } of net.wrong) { assert.equal(readDigit(net, pixels).digit, said); assert.notEqual(said, answer); }
  assert.deepEqual(net.history[0], [0, 49]);
  assert.deepEqual(net.history.at(-1), [120, TEST_IMAGES - net.wrong.length]);
});

test('drawn strokes become pixels like the data\'s, and are read', () => {
  assert.ok(rasterize([]).every(v => v === 0));
  const drawn = {
    1: [[[5, 1], [5, 9]]], 4: [[[5.5, 1], [2.2, 6.4], [8, 6.4]], [[6.2, 3.5], [6.2, 9.4]]], 7: [[[2.4, 1], [7.6, 1], [4.4, 9.2]]],
    2: [[[2.8, 2.5], [4.5, 1], [7, 2], [6.6, 4], [3, 8.8], [7.6, 8.8]]], 5: [[[7, 1], [3, 1], [3, 4.5], [6, 4.6], [7.2, 6.5], [6, 8.8], [3, 8.8]]],
  };
  for (const [digit, strokes] of Object.entries(drawn)) {
    const pixels = rasterize(strokes);
    assert.ok(pixels.length === 64 && pixels.every(v => Number.isInteger(v) && v >= 0 && v <= 16));
    assert.equal(readDigit(net, pixels).digit, Number(digit));
    assert.deepEqual(rasterize(strokes.map(s => s.map(([x, y]) => [x * 7 + 3, y * 7 - 1]))), pixels, 'the size and the place do not matter');
  }
});

test('a detector answers only to its own shape', () => {
  const pictures = { 縦棒: [0, 1, 0, 0, 1, 0, 0, 1, 0], 横棒: [0, 0, 0, 1, 1, 1, 0, 0, 0], ななめ: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  for (const [kind, weights] of Object.entries(DETECTORS)) {
    for (const [shape, picture] of Object.entries(pictures)) assert.equal(relu(dot(weights, picture) + DETECTOR_B), kind === shape ? 1 : 0);
    assert.equal(relu(dot(weights, Array(9).fill(1)) + DETECTOR_B), 0);
  }
});

test('the smallest network: slopes by a small step, and one step of training', () => {
  const g = slopesTiny(TINY), h = 1e-6;
  assert.ok(close((runTiny({ ...TINY, w1: TINY.w1 + h }).loss - runTiny({ ...TINY, w1: TINY.w1 - h }).loss) / (2 * h), g.dw1, 1e-6));
  assert.ok(close((runTiny({ ...TINY, w2: TINY.w2 + h }).loss - runTiny({ ...TINY, w2: TINY.w2 - h }).loss) / (2 * h), g.dw2, 1e-6));
  const next = runTiny(stepTiny(TINY));
  assert.ok(close(next.y, 5.7424) && close(next.loss, 0.5512, 0.0001));
});

test('the quick checks give what the sums give', () => {
  checkAnswers(readWorkshop('digits'), {
    '1-2': 28 * 28, '2-1': dot([1, 0, 1], [2, 5, -1]), '2-2': relu(dot(DETECTORS['縦棒'], [0, 1, 0, 0, 1, 0, 0, 1, 0]) + DETECTOR_B), '2-3': relu(-5),
    '3-1': multiply([[1, 2], [3, -1]], [1, 3])[0], '3-2': 64 * 24, '3-3': 2 * 3,
    '4-1': 4 * 5, '4-2': slopesTiny(TINY).dw1, '4-3': slopesTiny(TINY).dw2,
    '5-1': stepTiny(TINY).w1, '5-2': 100 / 10, '5-3': `約${Math.round(100 * (TEST_IMAGES - net.wrong.length) / TEST_IMAGES)}%`,
  });
});
