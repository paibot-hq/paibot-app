import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL, backward, formula, increment, pool, shiftRight, windowMax } from './lesson-demos/arch/pooling-math.ts';

test('grid: max, average and GAP of the starting map', () => {
  assert.deepEqual(pool(INITIAL, 'max'), [[4, 3], [3, 6]]);
  assert.deepEqual(pool(INITIAL, 'avg'), [[1.75, 1.25], [1.25, 3.75]]);
  assert.deepEqual(pool(INITIAL, 'gap'), [[32 / 16]]);
  assert.equal(formula(INITIAL, 'max', 0, 0), 'max(2, 1, 4, 0) = 4');
  assert.equal(formula(INITIAL, 'avg', 1, 1), '(5 + 2 + 2 + 6) / 4 = 3.75');
  assert.equal(formula(INITIAL, 'gap'), '（16 マスの合計 32）/ 16 = 2');
  assert.equal(pool([[1, 5], [3, 2]].map(r => [...r, 0, 0]).concat([[0, 0, 0, 0], [0, 0, 0, 0]]), 'max')[0][0], 5, 'the lesson\'s check');
});

test('grid: gradients back to the input', () => {
  const g = backward(INITIAL, 'max');
  assert.equal(g.flat().reduce((a, b) => a + b), 4, 'one 1 per window');
  assert.equal(g[1][0], 1);
  assert.equal(g[3][3], 1);
  assert.ok(backward(INITIAL, 'avg').flat().every(v => v === 0.25));
  assert.ok(backward(INITIAL, 'gap').flat().every(v => v === 1 / 16));
});

test('grid: ties take the cell nearest the top left; taps wrap 9 → 0; the shift', () => {
  const tie = [[7, 7, 0, 0], [7, 1, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  const m = windowMax(tie, 0, 0);
  assert.deepEqual(m.at, [0, 0]);
  assert.equal(m.tie, true);
  assert.equal(windowMax(tie, 1, 1).tie, true, 'all 0: a tie');
  assert.equal(windowMax(INITIAL, 0, 0).tie, false);
  assert.equal(increment([[9]], 0, 0)[0][0], 0);
  assert.equal(increment(INITIAL, 0, 0)[0][0], 3);
  assert.equal(INITIAL[0][0], 2, 'not changed in place');
  const s = shiftRight(INITIAL);
  assert.deepEqual(s[0], [0, 2, 1, 0]);
  assert.deepEqual(pool(s, 'max'), [[4, 1], [1, 5]], 'one window keeps its output, three change');
});

test('grid: the GAP formula in English and Chinese', () => {
  assert.equal(formula(INITIAL, 'gap', 0, 0), formula(INITIAL, 'gap'), 'ja by default');
  assert.equal(formula(INITIAL, 'gap', 0, 0, 'en'), '(sum of the 16 cells 32) / 16 = 2');
  assert.equal(formula(INITIAL, 'gap', 0, 0, 'zh'), '（16 个格子之和 32）/ 16 = 2');
  assert.equal(formula(INITIAL, 'max', 0, 0, 'en'), 'max(2, 1, 4, 0) = 4');
  assert.equal(formula(INITIAL, 'avg', 1, 1, 'zh'), '(5 + 2 + 2 + 6) / 4 = 3.75');
});
