import assert from 'node:assert/strict';
import test from 'node:test';
import { FREE_STEPS, LOCK_DONE, canDeadlock, lockPress, lockStart, raceDone, raceOutcomes, racePress, raceStart, raceSteps, stuck } from './lesson-demos/os/concurrency-math.ts';

const race = (presses, locked) => [...presses].reduce((s, who) => racePress(s, Number(who), locked), raceStart());
const locks = (presses, order) => [...presses].reduce((s, who) => lockPress(s, Number(who), order), lockStart());

test('concurrency: only 2 of the 20 orders keep both payments; with the lock every order does', () => {
  assert.deepEqual(raceOutcomes(false), [{ balance: 13000, orders: 2 }, { balance: 12000, orders: 9 }, { balance: 11000, orders: 9 }]);
  assert.deepEqual(raceOutcomes(true), [{ balance: 13000, orders: 2 }]);
  assert.equal(race('000111', false).balance, 13000);
  assert.equal(race('010101', false).balance, 12000, 'the order the lesson tells: both read 10,000, A writes 11,000, B writes 12,000');
  assert.ok(raceDone(race('010101', false), false));
});

test('concurrency: a worker that finds the lock taken waits, and goes on after it is given back', () => {
  const waiting = race('01', true);
  assert.deepEqual([waiting.last.blocked, waiting.pc], [true, [1, 0]]);
  const done = race('0100001' + '1'.repeat(raceSteps(true).length - 1), true);
  assert.ok(raceDone(done, true));
  assert.equal(done.balance, 13000);
  assert.equal(race('0000000', false).pc[0], FREE_STEPS.length, 'pressing on after the end changes nothing');
});

test('concurrency: locks taken in opposite orders can deadlock, in the same order they cannot', () => {
  assert.equal(canDeadlock('own'), true);
  assert.equal(canDeadlock('same'), false);
  assert.ok(stuck(locks('0101', 'own')));
  assert.ok(stuck(locks('01010101', 'own')), 'and it stays so');
  assert.deepEqual(locks('000111', 'own').pc, [LOCK_DONE, LOCK_DONE], 'one after the other it goes well even so');
  assert.deepEqual(locks('01000111', 'same').pc, [LOCK_DONE, LOCK_DONE]);
  assert.deepEqual(locks('01000111', 'same').holder, { A: null, B: null });
});
