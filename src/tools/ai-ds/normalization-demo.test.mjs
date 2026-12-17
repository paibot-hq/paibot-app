import assert from 'node:assert/strict';
import test from 'node:test';
import { C, HW, N, setOf, setSize } from './lesson-demos/nn/normalization-math.ts';

test('axes-cube: each method\'s sets have the size and count it says', () => {
  for (const [norm, gs] of [['batch', [2]], ['layer', [2]], ['instance', [2]], ['group', [1, 2, 4, 8]]]) for (const g of gs) {
    const count = new Map();
    for (let n = 0; n < N; n++) for (let c = 0; c < C; c++) { const s = setOf(norm, g, n, c); count.set(s, (count.get(s) ?? 0) + HW); }
    const want = setSize(norm, g);
    assert.equal(count.size, want.count, `${norm} G=${g}`);
    for (const size of count.values()) assert.equal(size, want.size);
  }
  assert.deepEqual(setSize('batch', 2), { size: 24, count: 8 });
  assert.deepEqual(setSize('layer', 2), { size: 48, count: 4 });
  assert.deepEqual(setSize('instance', 2), { size: 6, count: 32 });
  assert.deepEqual(setSize('group', 1), setSize('layer', 2));
  assert.deepEqual(setSize('group', 8), setSize('instance', 2));
});
