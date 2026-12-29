import assert from 'node:assert/strict';
import test from 'node:test';
import { RUNS, SPARE, TABLE, bringIn, faultsOf, pagingTrace, translate } from './lesson-demos/os/memory-management-math.ts';

test('memory management: an address is split into page and offset, and only the page is replaced', () => {
  assert.deepEqual(translate(2345), { page: 2, offset: 345, frame: 1, physical: 1345 });
  assert.deepEqual(translate(3070), { page: 3, offset: 70, frame: 5, physical: 5070 });
  assert.equal(translate(1500).physical, null, 'page 1 is not in the main memory');
  const used = TABLE.filter(frame => frame !== null);
  assert.equal(new Set(used).size, used.length, 'no two pages share a frame');
  assert.ok(SPARE.every(frame => !used.includes(frame)));
  const full = bringIn(bringIn(TABLE, 4), 1);
  assert.deepEqual([translate(4000, full).physical, translate(1500, full).physical], [2000, 4500]);
  assert.deepEqual([...full].sort(), [0, 1, 2, 3, 4, 5]);
});

test('memory management: the faults the lesson gives', () => {
  const faults = (run, policy) => [3, 4].map(count => faultsOf(RUNS[run], count, policy));
  assert.deepEqual(faults('odd', 'fifo'), [9, 10], 'more frames, more faults');
  assert.deepEqual(faults('odd', 'lru'), [10, 8]);
  assert.deepEqual(faults('odd', 'opt'), [7, 6]);
  assert.deepEqual(faults('often', 'fifo'), [9, 8]);
  assert.deepEqual(faults('often', 'lru'), [7, 7]);
  assert.deepEqual(faults('round', 'lru'), [12, 4]);
  assert.deepEqual(faults('round', 'fifo'), [12, 4]);
  assert.deepEqual(faults('round', 'opt'), [6, 4]);
});

test('memory management: the traces are consistent, and no rule beats the optimal one', () => {
  for (const refs of Object.values(RUNS)) for (const count of [3, 4]) for (const policy of ['fifo', 'lru', 'opt']) {
    const states = pagingTrace(refs, count, policy);
    assert.equal(states.length, refs.length + 1);
    for (const s of states.slice(1)) {
      assert.equal(s.frames[s.slot], refs[s.at]);
      const there = s.frames.filter(page => page !== null);
      assert.equal(new Set(there).size, there.length);
      if (s.out !== null) assert.ok(s.fault);
    }
    assert.ok(faultsOf(refs, count, 'opt') <= faultsOf(refs, count, policy));
  }
});
