import assert from 'node:assert/strict';
import test from 'node:test';
import { ASCENDING, FORMULA, LETTERS, MIXED, TARGETS, build, height, recorded, searchPath, tour } from './lesson-demos/data-structures/trees-math.ts';

const write = (tree, order) => { const passes = tour(tree); return recorded(passes, passes.length, order).map(p => p.label).join(' '); };

test('trees: one walk passes every node three times and gives the three orders of the lesson', () => {
  const passes = tour(LETTERS);
  assert.equal(passes.length, 18);
  for (const key of 'ABCDEF') assert.deepEqual(passes.filter(p => p.key === key).map(p => p.visit), [1, 2, 3]);
  assert.equal(write(LETTERS, 'pre'), 'A B D E C F');
  assert.equal(write(LETTERS, 'in'), 'D B E A C F');
  assert.equal(write(LETTERS, 'post'), 'D E B F C A');
  assert.equal(write(FORMULA, 'pre'), '× － 8 2 3');
  assert.equal(write(FORMULA, 'in'), '8 － 2 × 3');
  assert.equal(write(FORMULA, 'post'), '8 2 － 3 ×');
});

test('trees: the search tree keeps its order, and the order of insertion decides its height', () => {
  for (const keys of [MIXED, ASCENDING]) {
    const tree = build(keys);
    assert.equal(write(tree, 'in'), ASCENDING.join(' '), 'in-order is ascending');
    for (const x of keys) assert.equal(searchPath(tree, x).at(-1).go, 'found');
    assert.notEqual(searchPath(tree, 65).at(-1).go, 'found');
  }
  assert.deepEqual([height(build(MIXED)), height(build(ASCENDING))], [2, 6]);
  assert.deepEqual(TARGETS.map(x => searchPath(build(MIXED), x).length), [3, 2, 3]);
  assert.deepEqual(TARGETS.map(x => searchPath(build(ASCENDING), x).length), [7, 2, 6]);
  // The quick checks of the lesson.
  assert.deepEqual(searchPath(build(MIXED), 45).map(c => c.key), [50, 30, 40]);
  assert.equal(searchPath(build([1, 2, 3, 4, 5]), 5).length, 5);
});
