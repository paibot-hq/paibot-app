import assert from 'node:assert/strict';
import test from 'node:test';
import { DECIMALS, bitsOf, digitsOf, doubling, hexOf, valueOf } from './lesson-demos/discrete/bases-math.ts';

test('bases: eight bits and two hex digits say the same number', () => {
  for (let value = 0; value < 256; value++) {
    const bits = bitsOf(value, 8);
    assert.equal(valueOf(bits), value);
    assert.equal(bits.join(''), value.toString(2).padStart(8, '0'));
    assert.equal(hexOf(valueOf(bits.slice(0, 4)), 1) + hexOf(valueOf(bits.slice(4)), 1), hexOf(value, 2));
  }
  assert.equal(hexOf(255, 2), 'FF');
  assert.equal(hexOf(153, 2), '99');
});

test('bases: doubling gives the digits of the lesson, and stops only where the number does', () => {
  assert.equal(digitsOf(doubling('0.625')), '101');
  assert.equal(digitsOf(doubling('0.6875')), '1011');
  const tenth = doubling('0.1');
  assert.deepEqual(tenth.rows.slice(0, 5).map(row => row.rest / tenth.scale), [0.2, 0.4, 0.8, 0.6, 0.2]);
  assert.equal(digitsOf(tenth), '000110011');
  assert.deepEqual([tenth.end, tenth.cycleFrom, tenth.cycleLength], ['cycle', 1, 4]);
  for (const text of [...DECIMALS, '0.2', '0.375', '0.6']) {
    const run = doubling(text), digits = digitsOf(run);
    // JavaScript's own binary digits agree with the run as far as it goes.
    assert.equal(Number(text).toString(2).slice(2, 2 + digits.length), digits);
    assert.equal(run.end, ['0.625', '0.6875', '0.375'].includes(text) ? 'done' : 'cycle');
    assert.ok(run.rows.length <= 10);
  }
});
