import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { callRun, canMove, fewestMoves, hanoiRun, moveDisc, startPegs } from './lesson-demos/algorithms/recursion-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/algorithms/recursion.json', import.meta.url), 'utf8'));

test('recursion: the calls go in, come back in the reverse order, and give the right value', () => {
  for (const [fn, values] of [['fact', [1, 1, 2, 6, 24, 120]], ['fib', [0, 1, 1, 2, 3, 5]]]) for (const memo of [false, true]) for (let n = 0; n <= 5; n++) {
    const { root, calls, states } = callRun(fn, n, memo);
    assert.equal(root.value, values[n], `${fn}(${n})`);
    assert.equal(states.length, 2 * calls.length, 'a call and a return each');
    assert.ok(calls.every((call, k) => call.key === `${k}`));
    const stack = [];
    for (const s of states) {
      if (s.event === 'call') stack.push(s.key); else assert.equal(stack.pop(), s.key, 'the last called is the first to return');
      assert.deepEqual(s.waiting, stack);
    }
    assert.equal(states.at(-1).called, calls.length);
    assert.equal(states.at(-1).waiting.length, 0);
  }
});

test('recursion: the counts of the lesson', () => {
  const table = lesson.formal.find(section => section.heading === 'フィボナッチ数の呼出し回数').blocks[0].table;
  const [ns, fs, cs] = [0, 1, 2].map(k => table.slice(1).map(row => Number(row[k].replaceAll(',', ''))));
  for (const [k, n] of ns.entries()) {
    if (n > 10) continue;
    const run = callRun('fib', n);
    assert.equal(run.root.value, fs[k]);
    assert.equal(run.calls.length, cs[k]);
  }
  const five = callRun('fib', 5), depth = run => Math.max(...run.states.map(s => s.waiting.length));
  assert.equal(five.calls.filter(call => call.n === 3).length, 2, 'fib(3) twice in fib(5)');
  assert.equal(depth(five), 5);
  assert.equal(depth(callRun('fact', 5)), 6);
  assert.equal(callRun('fib', 5, true).calls.length, 9);
});

test('recursion: the tower is moved by the rules, in the fewest moves', () => {
  for (let n = 1; n <= 5; n++) {
    const states = hanoiRun(n);
    assert.equal(states.length - 1, fewestMoves(n));
    for (const [k, s] of states.entries()) {
      if (k === 0) { assert.deepEqual(s.pegs, startPegs(n)); continue; }
      const before = states[k - 1].pegs;
      assert.equal(canMove(before, s.from, s.to), 'ok');
      assert.deepEqual(moveDisc(before, s.from, s.to), s.pegs);
      assert.equal(s.pegs[s.to].at(-1), s.disc);
      assert.deepEqual([s.asks.at(-1).from, s.asks.at(-1).to, s.asks.at(-1).count], [s.from, s.to, s.disc], 'the call running asked for this move');
      assert.deepEqual(s.asks[0], { count: n, from: 0, to: 2 });
    }
    assert.deepEqual(states.at(-1).pegs, [[], [], startPegs(n)[0]]);
  }
  assert.equal(canMove(startPegs(3), 1, 0), 'empty');
  assert.equal(canMove(moveDisc(startPegs(3), 0, 1), 0, 1), 'too-big');
  assert.equal(fewestMoves(4), 15);
  assert.equal(Math.floor(Number(2n ** 64n - 1n) / (365.25 * 86_400) / 1e10), 58, 'about 580,000,000,000 years');
});
