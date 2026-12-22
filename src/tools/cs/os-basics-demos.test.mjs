import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTS, FRESH, TEXT, callsFor, crash, flush, held, journey, put } from './lesson-demos/os/basics-math.ts';

const writeAll = size => TEXT.reduce(w => put(w, size), FRESH);

test('basics: the kernel stands between an app and the disk only when the CPU has modes', () => {
  for (const { value } of ACTS) {
    const stops = journey(value, true);
    assert.ok(stops.length <= 5 && stops.at(-1).end && stops.slice(0, -1).every(stop => !stop.end));
    for (const stop of stops) assert.equal(stop.mode, stop.lane === 'app' ? 'user' : 'kernel', 'with modes, only the kernel reaches past the wall');
    assert.notEqual(stops.at(-1).end, 'bad');
    assert.ok(journey(value, false).every(stop => stop.mode === null));
  }
  for (const act of ['forbidden', 'direct']) assert.equal(journey(act, false).at(-1).end, 'bad');
  assert.ok(journey('add', true).every(stop => stop.lane === 'app'), 'adding needs no kernel');
});

test('basics: a buffer saves system calls, and loses what it holds when the app dies', () => {
  assert.equal(TEXT.length, 16);
  assert.deepEqual([1, 4, 8].map(size => writeAll(size).calls), [16, 4, 2]);
  for (const size of [1, 4, 8]) assert.equal(writeAll(size).calls, callsFor(16, size));
  let w = FRESH;
  for (let i = 0; i < 13; i++) w = put(w, 8);
  assert.equal(held(w), 5);
  assert.equal(TEXT.slice(0, crash(w).saved).join(''), 'きょうの売上は1');
  assert.equal(put(crash(w), 8).written, 13);
  assert.deepEqual([flush(w).saved, flush(w).calls, flush(w).last], [13, 2, 5]);
  // The numbers of the lesson: a million letters, a thousand at a time; 1,000 letters eight at a time.
  assert.deepEqual([callsFor(1_000_000, 1), callsFor(1_000_000, 1000), callsFor(1000, 8)], [1_000_000, 1000, 125]);
});
