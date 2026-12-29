import assert from 'node:assert/strict';
import test from 'node:test';
import { SHUFFLED, SORTED, binaryTrace, linearTrace, worstBinary } from './lesson-demos/algorithms/searching-math.ts';

test('searching: the traces find what is there, in the steps the lesson says', () => {
  for (const target of [...SORTED, 50, 1, 99]) {
    const [linear, binary] = [linearTrace(SORTED, target), binaryTrace(SORTED, target)].map(states => states.at(-1));
    const there = SORTED.includes(target);
    assert.equal(linear.result, there ? 'found' : 'missing');
    assert.equal(binary.result, there ? 'found' : 'missing');
    if (there) assert.equal(binary.mid, SORTED.indexOf(target) + 1);
    assert.ok(binary.looked <= worstBinary(SORTED.length));
    assert.ok(binaryTrace(SORTED, target).slice(0, -1).every(state => state.result === 'going'));
  }
  assert.deepEqual([...SHUFFLED].sort((a, b) => a - b), SORTED);
  assert.equal(binaryTrace(SHUFFLED, 52).at(-1).result, 'missing', 'on unsorted cards binary search misses a card that is there');
  assert.equal(worstBinary(1_000_000), 20);
});
