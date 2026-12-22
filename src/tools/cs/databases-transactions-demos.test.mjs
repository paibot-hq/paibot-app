import assert from 'node:assert/strict';
import test from 'node:test';
import { ORDERS, RIGHT, finished, isBlocked, isDeadlock, locksStart, locksStep, plan, rollBack, seatsDone, seatsOutcomes, seatsStart, seatsStep } from './lesson-demos/databases/transactions-math.ts';

const run = (moves, locked) => [...moves].reduce((s, who) => seatsStep(s, who, locked), seatsStart);

test('transactions: the lost update of the lesson, and what a lock changes', () => {
  // A and B read 10, A writes 7, then B writes 8: the eight seats of the hook.
  const lost = run('ABABAB', false);
  assert.ok(seatsDone(lost, false));
  assert.deepEqual(lost.read, { A: 10, B: 10 });
  assert.equal(lost.left, 8);
  assert.equal(run('AAABBB', false).left, RIGHT);
  // The demo's note: 5, 7 or 8 without locks, always 5 with them.
  assert.deepEqual(seatsOutcomes(false), [5, 7, 8]);
  assert.deepEqual(seatsOutcomes(true), [RIGHT]);
  // The one who waits reads what the other left.
  const waited = run('ABBB', true);
  assert.equal(waited.waiting, 'B');
  assert.equal(waited.log.filter(e => e.wait).length, 1);
  assert.equal(run('ABAAABB', true).read.B, 7);
  assert.equal(plan(true)[0], 'lock', 'the lock comes before reading');
});

test('transactions: crossed orders deadlock when they alternate, and one rolled back frees the other', () => {
  let s = [...'ABAB'].reduce((state, who) => locksStep(state, who, 'crossed'), locksStart);
  assert.ok(isDeadlock(s));
  s = rollBack(s, 'B');
  s = [...'AABBB'].reduce((state, who) => locksStep(state, who, 'crossed'), s);
  assert.ok(finished(s, 'A') && finished(s, 'B'));
  assert.deepEqual(s.holder, { 座席: null, 駐車場: null });
  assert.equal(s.undone, 1);
});

test('transactions: the wait is over once the other has finished', () => {
  let s = [...'AB'].reduce((state, who) => locksStep(state, who, 'same'), locksStart);
  assert.ok(isBlocked(s, 'B'));
  s = [...'AA'].reduce((state, who) => locksStep(state, who, 'same'), s);
  assert.ok(finished(s, 'A') && !isBlocked(s, 'B'));
  assert.equal(locksStep(s, 'B', 'same').holder.座席, 'B');
});

test('transactions: the same order never deadlocks, whoever goes next', () => {
  for (const order of Object.keys(ORDERS)) {
    const seen = new Set(), todo = [locksStart];
    let stuck = false, ends = 0;
    while (todo.length) {
      const s = todo.pop(), key = JSON.stringify([s.step, s.holder, s.waits]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (isDeadlock(s)) { stuck = true; continue; }
      if (finished(s, 'A') && finished(s, 'B')) ends++;
      for (const who of ['A', 'B']) todo.push(locksStep(s, who, order));
    }
    assert.equal(stuck, order === 'crossed');
    assert.ok(ends > 0);
  }
});
