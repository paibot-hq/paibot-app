import assert from 'node:assert/strict';
import test from 'node:test';
import { CACHE_PLACES, WRITE_RUNS, walkTime, walkTrace, writeTrace } from './lesson-demos/architecture/memory-math.ts';

test('memory: walking the table misses 16 times by rows, 64 by columns, and 16 again once a whole column fits', () => {
  const end = (order, places) => { const { hits, misses } = walkTrace(order, places).at(-1); return [hits, misses]; };
  assert.deepEqual(end('rows', 4), [48, 16]);
  assert.deepEqual(end('columns', 4), [0, 64]);
  assert.deepEqual(end('columns', 8), [48, 16]);
  assert.deepEqual(end('rows', 8), [48, 16]);
  assert.equal(walkTime(walkTrace('rows', 4).at(-1)) / 64, 25.75);
  for (const order of ['rows', 'columns']) for (const places of [4, 8]) {
    const states = walkTrace(order, places);
    assert.equal(states.length, 65);
    assert.ok(states.every(s => s.lines.length <= places && new Set(s.lines).size === s.lines.length));
    assert.ok(states.at(-1).seen.every(x => x !== null), 'every element is looked at');
  }
});

test('memory: four writes to one place reach the main memory once with write-back, four different ones four times', () => {
  const same = writeTrace('same').at(-1), spread = writeTrace('spread').at(-1);
  assert.deepEqual([same.throughWrites, same.backWrites], [4, 1]);
  assert.deepEqual([spread.throughWrites, spread.backWrites], [4, 4]);
  for (const run of Object.keys(WRITE_RUNS)) {
    const states = writeTrace(run), last = states.at(-1);
    assert.deepEqual(last.back, last.through, 'in the end both methods leave the same main memory');
    assert.ok(states.every(s => s.cache.length <= CACHE_PLACES));
    // What the cache holds is what write-through has in the main memory, and what write-back lacks is marked as changed.
    for (const s of states) for (const entry of s.cache) {
      assert.equal(entry.value, s.through[entry.place]);
      if (!entry.dirty) assert.equal(entry.value, s.back[entry.place]);
    }
  }
});
