import assert from 'node:assert/strict';
import test from 'node:test';
import { BOARD, PAIR, add, crash, happen, useful } from './lesson-demos/os/processes-math.ts';

const run = events => events.reduce((s, e) => happen(s, typeof e === 'string' ? { kind: e } : { kind: 'done', who: e[0] }), BOARD);
const places = s => [s.running, s.ready.join(''), s.waiting.join('')];

test('processes: three processes keep to the four transitions', () => {
  const kinds = ['timeout', 'request', 'jump', ['A'], ['B'], ['C']];
  // Every board reachable in a few events: nobody is lost, and the CPU is free only when nobody is ready.
  let boards = [BOARD];
  for (let depth = 0; depth < 5; depth++) {
    boards = boards.flatMap(s => kinds.map(k => happen(s, typeof k === 'string' ? { kind: k } : { kind: 'done', who: k[0] })));
    for (const s of boards) {
      assert.deepEqual([s.running, ...s.ready, ...s.waiting].filter(Boolean).sort(), ['A', 'B', 'C']);
      assert.ok(s.running !== null || s.ready.length === 0);
    }
  }
  assert.deepEqual(places(run(['request'])), ['B', 'C', 'A']);
  assert.deepEqual(places(run(['request', ['A']])), ['B', 'CA', ''], 'the wait over, A queues up instead of running');
  assert.deepEqual(places(run(['request', 'jump'])), ['B', 'C', 'A']);
  assert.equal(run(['request', 'jump']).refused, 'A');
  assert.deepEqual(places(run(['request', 'request', 'request'])), [null, '', 'ABC']);
  assert.deepEqual(places(run(['request', 'request', 'request', ['B']])), ['B', '', 'AC']);
});

test('processes: threads share the counter and the fate, processes neither', () => {
  const play = kind => add(add(add(PAIR, 0, kind), 1, kind), 0, kind);
  assert.deepEqual([play('threads').count, play('threads').own], [[3, 3], [2, 1]]);
  assert.deepEqual([play('processes').count, play('processes').own], [[2, 1], [2, 1]]);
  assert.deepEqual(crash(PAIR, 0, 'threads').alive, [false, false]);
  assert.deepEqual(crash(PAIR, 0, 'processes').alive, [false, true]);
  // The lesson's numbers: a 0.01 ms switch after a slice of 4 ms, and of 0.01 ms.
  assert.ok(Math.abs(useful(4, 0.01) - 0.9975) < 1e-4);
  assert.equal(useful(0.01, 0.01), 0.5);
});
