import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { LESSON_HEAP, SLOTS_HEAP, addTrace, broken, family, heapTree, heightOf, isHeap, takeTrace } from './lesson-demos/data-structures/heaps-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/data-structures/heaps.json', import.meta.url), 'utf8'));
const sorted = xs => [...xs].sort((a, b) => a - b);

test('heaps: adding and taking keep the heap, one swap a state, within the height', () => {
  let seed = 7;
  const random = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 200; round++) {
    let heap = [];
    for (let k = 0; k < 14; k++) {
      const value = random(30), states = addTrace(heap, value), last = states.at(-1);
      assert.ok(isHeap(last.heap));
      assert.deepEqual(sorted(last.heap), sorted([...heap, value]));
      assert.ok(last.swaps <= heightOf(last.heap.length));
      assert.equal(states.filter(s => s.what === 'swapped').length, last.swaps);
      heap = last.heap;
    }
    const out = [], all = sorted(heap);
    while (heap.length) {
      const last = takeTrace(heap).at(-1);
      assert.ok(isHeap(last.heap));
      assert.ok(last.heap.length === 0 || last.swaps <= heightOf(last.heap.length));
      out.push(last.taken);
      heap = last.heap;
    }
    assert.deepEqual(out, all, 'they come out smallest first');
  }
});

test('heaps: the numbers the lesson walks through', () => {
  assert.ok(isHeap(LESSON_HEAP) && isHeap(SLOTS_HEAP));
  // The table of step 4: the heap with 4 behind it, then after each swap.
  const rows = lesson.steps[3].blocks[0].table.slice(1).map(row => row.slice(1).map(Number));
  assert.deepEqual(addTrace(LESSON_HEAP, 4).filter(s => s.what === 'placed' || s.what === 'swapped').map(s => s.heap), rows);
  assert.equal(addTrace(LESSON_HEAP, 1).at(-1).swaps, 3);
  assert.deepEqual(takeTrace([3, 6, 4, 10, 7, 9, 5]).at(-1).heap, [4, 6, 5, 10, 7, 9]);
  assert.deepEqual(broken([4, 9, 6, 10, 12, 5, 8]), [6]);
  assert.equal(heightOf(1_000_000), 19);
  assert.equal(heightOf(2000) - heightOf(1000), 1);
  // Going down past the larger child leaves the smaller one under it, as step 5 says and the demo shows.
  assert.ok(!isHeap(takeTrace(LESSON_HEAP, 'larger').at(-1).heap));
});

test('heaps: the numbers of the family agree with the tree, counted from 1 or from 0', () => {
  const n = SLOTS_HEAP.length;
  const walk = (node, parent) => {
    if (!node) return;
    const i = Number(node.key), key = x => x ? Number(x.key) : null;
    const want = { parent, left: key(node.left), right: key(node.right) };
    assert.deepEqual(family(i, n, 1), want);
    const less = x => x === null ? null : x - 1;
    assert.deepEqual(family(i - 1, n, 0), { parent: less(want.parent), left: less(want.left), right: less(want.right) });
    walk(node.left, i);
    walk(node.right, i);
  };
  walk(heapTree(SLOTS_HEAP), null);
});
