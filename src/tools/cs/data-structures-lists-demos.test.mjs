import assert from 'node:assert/strict';
import test from 'node:test';
import { CHAIN, SONGS, arrayCost, arrayRun, listCost, listRun, lost, placeOf, relink, walk } from './lesson-demos/data-structures/lists-math.ts';

test('lists: the arrows set in the right order put X in, in the wrong order lose the rest', () => {
  const right = relink(relink(CHAIN, 'x-next'), 'b-next');
  assert.deepEqual(walk(right), { order: ['A', 'B', 'X', 'C', 'D'], loop: false });
  assert.deepEqual(lost(right), []);
  const half = relink(CHAIN, 'b-next');
  assert.deepEqual(walk(half), { order: ['A', 'B', 'X'], loop: false });
  assert.deepEqual(lost(half), ['C', 'D']);
  const wrong = relink(half, 'x-next');
  assert.equal(wrong.X, 'X', 'X points at itself, as the lesson says');
  assert.deepEqual(walk(wrong), { order: ['A', 'B', 'X'], loop: true });
  assert.deepEqual(walk(relink(CHAIN, 'skip')).order, ['A', 'B', 'D']);
});

test('lists: each run ends with the right contents after as many steps as its cost says', () => {
  for (const op of ['front', 'middle', 'end', 'read']) {
    const n = SONGS.length, k = placeOf(op, n), array = arrayRun(op), list = listRun(op);
    assert.equal(array.length - 1, arrayCost(op, n), `${op}: array`);
    assert.equal(list.length - 1, listCost(op, n), `${op}: list`);
    const want = op === 'read' ? SONGS : [...SONGS.slice(0, k - 1), 'X', ...SONGS.slice(k - 1)];
    assert.deepEqual(array.at(-1).slots, want);
    assert.deepEqual(list.at(-1).order, want);
    // No value is ever overwritten before it has moved.
    for (const state of array) assert.deepEqual(state.slots.filter(x => x && x !== 'X'), SONGS);
  }
  // What the lesson says of a million elements.
  assert.deepEqual([arrayCost('front', 1e6), listCost('front', 1e6)], [1_000_001, 2]);
  assert.deepEqual([arrayCost('middle', 1e6), listCost('middle', 1e6)], [500_001, 500_002]);
  assert.deepEqual([arrayCost('read', 1e6), listCost('read', 1e6)], [1, 500_001]);
});
