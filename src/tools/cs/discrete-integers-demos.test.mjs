import assert from 'node:assert/strict';
import test from 'node:test';
import { moveOf, patternOf, read, shiftOf, textOf } from './lesson-demos/discrete/integers-math.ts';

test('integers: the ring reads as the lesson says, and jumps by 16 only at its border', () => {
  assert.equal(read(0b1101, 4, 'signed'), -3);
  assert.equal(read(0b1111, 4, 'signed'), -1);
  assert.equal(read(0b1111, 4, 'unsigned'), 15);
  assert.deepEqual(moveOf(7, 1, 'signed'), { before: 7, truth: 8, after: -8, crossed: true });
  assert.equal(moveOf(7, 1, 'unsigned').crossed, false);
  for (const reading of ['signed', 'unsigned']) for (let from = 0; from < 16; from++) for (const delta of [-1, 1, 5]) {
    const { truth, after, crossed } = moveOf(from, delta, reading), [low, high] = reading === 'signed' ? [-8, 7] : [0, 15];
    assert.equal(crossed, truth < low || truth > high);
    assert.equal(Math.abs(truth - after), crossed ? 16 : 0);
  }
});

test('integers: shifts double, halve toward the smaller whole number, or spoil a negative number', () => {
  const minus20 = patternOf(-20, 8);
  assert.equal(textOf(minus20, 8), '11101100');
  const twice = kind => shiftOf(shiftOf(minus20, kind).to, kind).to;
  assert.deepEqual(['left', 'arithmetic', 'logical'].map(kind => [textOf(twice(kind), 8), read(twice(kind), 8, 'signed')]),
    [['10110000', -80], ['11111011', -5], ['00111011', 59]], 'the table of the lesson');
  for (let value = -128; value < 128; value++) {
    const p = patternOf(value, 8);
    assert.equal(read(p, 8, 'signed'), value);
    assert.equal(read(shiftOf(p, 'arithmetic').to, 8, 'signed'), Math.floor(value / 2));
    assert.equal(shiftOf(p, 'logical').to, Math.floor(p / 2));
    if (value >= -64 && value < 64) assert.equal(read(shiftOf(p, 'left').to, 8, 'signed'), value * 2);
  }
});
