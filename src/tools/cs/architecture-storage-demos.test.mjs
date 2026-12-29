import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCKS, SECTORS, diskRun, raidLayout, recover, spent, usable } from './lesson-demos/architecture/storage-math.ts';

test('storage: the same four blocks take 12 ms in a row and 39 ms scattered, 4 ms of it reading', () => {
  for (const [placing, total] of [['row', 12], ['scattered', 39]]) {
    const events = diskRun(placing);
    assert.equal(events.at(-1).to, total);
    assert.equal(spent(events, 'read'), 4);
    events.reduce((at, e) => { assert.equal(e.from, at); assert.ok(e.to > e.from); return e.to; }, 0);
    // A block is read while it passes under the head, and the head is over its track by then.
    for (const e of events.filter(x => x.phase === 'read')) {
      assert.equal(e.from % SECTORS, BLOCKS[placing][e.block].sector);
      assert.equal(e.track, BLOCKS[placing][e.block].track);
    }
  }
});

test('storage: RAID 5 gives back any one disk and no two, RAID 1 one of its two, RAID 0 none', () => {
  const whole = level => raidLayout(level).map(row => row.map(cell => cell.bits));
  const lost = (level, broken) => recover(level, broken).flat().some(bits => bits === null);
  assert.deepEqual(whole('5')[0], ['1011', '0110', '1100', '0001'], 'the stripe the lesson works through');
  for (const level of ['0', '1', '5']) {
    const disks = whole(level)[0].length;
    assert.deepEqual(recover(level, []), whole(level));
    for (let a = 0; a < disks; a++) {
      if (level === '0') assert.ok(lost(level, [a]));
      else assert.deepEqual(recover(level, [a]), whole(level));
      for (let b = a + 1; b < disks; b++) assert.ok(lost(level, [a, b]));
    }
  }
  assert.deepEqual(raidLayout('5').map(row => row.findIndex(cell => cell.parity)), [3, 2, 1], 'the parity moves from disk to disk');
  assert.deepEqual(['0', '1', '5'].map(usable), [4, 1, 3]);
});
