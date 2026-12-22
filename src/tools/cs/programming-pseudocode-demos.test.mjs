import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DATA, FIRST, MOVES, boxesAfter, halveTrace, lostValue, maxTrace, nestedTrace, swapped } from './lesson-demos/programming/pseudocode-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/programming/pseudocode.json', import.meta.url), 'utf8'));

test('pseudocode: only a third box swaps the two, and three lines are enough', () => {
  const [ab, ba, ta, tb, at, bt] = MOVES;
  assert.deepEqual(boxesAfter([ab, ba]), { a: 3, b: 3, tmp: null });
  assert.equal(lostValue(boxesAfter([ab])), FIRST.a);
  assert.equal(lostValue(boxesAfter([ba])), FIRST.b);
  assert.deepEqual(boxesAfter([ta, ab]), { a: 3, b: 3, tmp: 7 }, 'the quick check of step 2');
  assert.ok(swapped(boxesAfter([ta, ab, bt])) && swapped(boxesAfter([tb, ba, at])));
  // Every way to press up to three lines, never reading an empty box: only those two swap.
  let ways = 0;
  const walk = moves => {
    const boxes = boxesAfter(moves);
    if (swapped(boxes)) { ways++; assert.equal(moves.length, 3); return; }
    if (moves.length < 3) for (const move of MOVES) if (boxes[move.from] !== null) walk([...moves, move]);
  };
  walk([]);
  assert.equal(ways, 2);
});

test('pseudocode: the traces print what the programs give, and each question has its answer among the choices', () => {
  const all = [];
  for (let n = 1; n <= 20; n++) {
    const trace = halveTrace(n);
    assert.equal(trace.steps.at(-1).out, Math.floor(Math.log2(n)));
    all.push(trace);
  }
  for (const data of DATA) {
    const trace = maxTrace(data);
    assert.equal(trace.steps.at(-1).out, Math.max(...data));
    all.push(trace);
  }
  for (let n = 1; n <= 4; n++) {
    const trace = nestedTrace(n);
    assert.equal(trace.steps.at(-1).out, n * (n + 1) / 2);
    assert.equal(trace.steps.filter(step => step.line === 4).length, n * (n + 1) / 2);
    all.push(trace);
  }
  assert.equal(lesson.steps[6].quick.answer, `${nestedTrace(4).steps.at(-1).out}`);
  for (const { code, names, steps } of all) {
    const lines = code.split('\n').length;
    for (const [k, step] of steps.entries()) {
      assert.ok(step.line >= 1 && step.line <= lines);
      assert.deepEqual(Object.keys(step.vars), [...names]);
      if (step.changed) assert.ok(names.includes(step.changed));
      if (!step.ask) continue;
      assert.ok(step.ask.options.includes(step.ask.answer) && step.ask.options.length >= 2);
      assert.equal(new Set(step.ask.options).size, step.ask.options.length);
      // What is asked is what the run does: the new value, or the line that comes next.
      if (step.ask.answer.endsWith('行目')) assert.equal(step.ask.answer, `${steps[k + 1].line}行目`);
      else if (step.changed) assert.equal(step.ask.answer, `${step.vars[step.changed]}`);
    }
  }
});
