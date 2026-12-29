import assert from 'node:assert/strict';
import test from 'node:test';
import { BIG, additions, bitsOfHalf, gapOf, kindOf, nearestHalf, nextHalf, partsOf, trueSum, valueOf } from './lesson-demos/discrete/reals-math.ts';

const patternOf = half => bitsOfHalf(half).join('');

test('reals: the sixteen-bit numbers are IEEE 754 half precision', () => {
  assert.equal(patternOf(nearestHalf(1)), '0011110000000000');
  assert.equal(patternOf(nearestHalf(-6.5)), '1100011010000000');
  assert.equal(valueOf(nearestHalf(0.1)), 0.0999755859375);
  assert.equal(valueOf(partsOf([...'0000000000000001'].map(Number))), 2 ** -24);
  assert.equal(kindOf(partsOf([...'0111110000000000'].map(Number))), 'infinity');
  assert.equal(kindOf(partsOf([...'0111110000000001'].map(Number))), 'nan');
  // Every finite number is the nearest to itself, and a gap below the next one.
  for (let pattern = 0; pattern < 0x7c00; pattern++) {
    const half = partsOf(pattern.toString(2).padStart(16, '0').split('').map(Number)), value = valueOf(half);
    assert.deepEqual(nearestHalf(value), half);
    if (pattern < 0x7bff) assert.equal(valueOf(nextHalf(half)) - value, gapOf(half));
  }
  assert.equal(valueOf(partsOf([...'0111101111111111'].map(Number))), 65504);
  assert.equal(valueOf(nextHalf(nearestHalf(65504))), Infinity);
});

test('reals: counting by 1 stops at 2048, as the lesson says', () => {
  assert.equal(gapOf(nearestHalf(1)), 1 / 1024);
  assert.equal(valueOf(nextHalf(nearestHalf(2048))), 2050);
  let x = 0;
  while (valueOf(nearestHalf(x + 1)) !== x) x = valueOf(nearestHalf(x + 1));
  assert.equal(x, 2048);
});

test('reals: with four digits the small numbers are lost, unless they are added first', () => {
  const last = (small, order) => additions(small, order).at(-1).kept;
  assert.equal(last(4, 'big-first'), BIG);
  assert.equal(last(4, 'small-first'), 10040);
  assert.equal(trueSum(4), 10040);
  assert.equal(last(6, 'big-first'), 10100);
  assert.equal(last(6, 'small-first'), trueSum(6));
  assert.ok(additions(6, 'small-first').slice(0, -1).every(row => row.exact === row.kept));
});
