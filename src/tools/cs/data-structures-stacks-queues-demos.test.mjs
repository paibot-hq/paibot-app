import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY, EXPRESSIONS, GOALS, goalState, putIn, rpnRun, takeOut } from './lesson-demos/data-structures/stacks-queues-math.ts';

// Every way to put three in and take three out.
function* runs(state = EMPTY) {
  if (state.stackOut.length === 3) { yield state; return; }
  if (state.put < 3) yield* runs(putIn(state));
  if (state.stack.length > 0) yield* runs(takeOut(state));
}

test('stacks-queues: five of the six orders come out of a stack, one out of a queue', () => {
  const ends = [...runs()];
  const orders = new Set(ends.map(s => s.stackOut.join('')));
  assert.deepEqual([...orders].sort(), ['ABC', 'ACB', 'BAC', 'BCA', 'CBA']);
  assert.ok(ends.every(s => s.queueOut.join('') === 'ABC'));
  assert.deepEqual(GOALS.filter(goal => !orders.has(goal)), ['CAB'], 'exactly one goal cannot be had');
});

test('stacks-queues: the demo says "cannot" exactly when the goal can no longer be reached', () => {
  const reach = (state, goal) => [...runs(state)].some(s => s.stackOut.join('') === goal);
  const visit = (state, goal) => {
    const now = goalState(state, goal), stuck = now.kind === 'wrong' || now.kind === 'buried';
    if (stuck) assert.ok(!reach(state, goal), `${goal}: ${JSON.stringify(state)}`);
    else if (goal !== 'CAB') assert.ok(reach(state, goal), `${goal}: ${JSON.stringify(state)}`);
    if (now.kind === 'done') assert.equal(state.stackOut.join(''), goal);
    if (state.put < 3) visit(putIn(state), goal);
    if (state.stack.length > 0) visit(takeOut(state), goal);
  };
  for (const goal of GOALS) visit(EMPTY, goal);
});

test('stacks-queues: the reverse Polish runs give the values of the expressions, and the wrong side shows only for － and ÷', () => {
  const ascii = text => text.replaceAll('＋', '+').replaceAll('－', '-').replaceAll('×', '*').replaceAll('÷', '/');
  for (const { infix, rpn } of EXPRESSIONS) {
    const end = rpnRun(rpn).at(-1);
    assert.deepEqual(end.stack, [Function(`return ${ascii(infix)}`)()], infix);
    assert.equal(rpnRun(rpn).length, rpn.split(' ').length + 1);
    assert.equal(rpnRun(rpn, true).at(-1).stack[0] === end.stack[0], !/[－÷]/.test(rpn), infix);
  }
  // The table of the lesson: 3 4 2 × ＋
  assert.deepEqual(rpnRun('3 4 2 × ＋').map(s => s.stack), [[], [3], [3, 4], [3, 4, 2], [3, 8], [11]]);
});
