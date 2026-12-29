// The logic of the stacks and queues demos (./stacks-queues.tsx): the same ins and outs done on a stack and on a queue, and a
// reverse Polish expression worked out on a stack, a state a token.

// order: A, B, C go in in this order, and one comes out at any time.
export const ITEMS = ['A', 'B', 'C'];
export interface Both { put: number; stack: string[]; queue: string[]; stackOut: string[]; queueOut: string[] }
export const EMPTY: Both = { put: 0, stack: [], queue: [], stackOut: [], queueOut: [] };
export const putIn = (s: Both): Both => s.put >= ITEMS.length ? s
  : { ...s, put: s.put + 1, stack: [...s.stack, ITEMS[s.put]], queue: [...s.queue, ITEMS[s.put]] };
export const takeOut = (s: Both): Both => s.stack.length === 0 ? s : {
  ...s, stack: s.stack.slice(0, -1), stackOut: [...s.stackOut, s.stack[s.stack.length - 1]], queue: s.queue.slice(1), queueOut: [...s.queueOut, s.queue[0]],
};
export const GOALS = ['BAC', 'CBA', 'ABC', 'CAB'];

// Where a goal for the stack's order stands: reached, still open, already out in another order ("wrong"), or the one wanted next
// lies under another, so that it can no longer be next ("buried").
export type GoalState = { kind: 'done' | 'open' | 'wrong' } | { kind: 'buried'; want: string; above: string };
export function goalState(s: Both, goal: string): GoalState {
  if (s.stackOut.some((x, i) => x !== goal[i])) return { kind: 'wrong' };
  if (s.stackOut.length === goal.length) return { kind: 'done' };
  const want = goal[s.stackOut.length], at = s.stack.indexOf(want);
  return at >= 0 && at < s.stack.length - 1 ? { kind: 'buried', want, above: s.stack[s.stack.length - 1] } : { kind: 'open' };
}

// rpn: `swapped` puts the value taken out first on the left of the operator, which is the mistake to see.
export const EXPRESSIONS = [
  { infix: '3＋4×2', rpn: '3 4 2 × ＋' },
  { infix: '(8－2)÷3', rpn: '8 2 － 3 ÷' },
  { infix: '(3＋4)×2', rpn: '3 4 ＋ 2 ×' },
];
export interface RpnState { at: number | null; stack: number[]; did: null | { left: number; op: string; right: number; result: number } }
const apply = (a: number, op: string, b: number) => op === '＋' ? a + b : op === '－' ? a - b : op === '×' ? a * b : a / b;
export function rpnRun(rpn: string, swapped = false): RpnState[] {
  const states: RpnState[] = [{ at: null, stack: [], did: null }];
  let stack: number[] = [];
  rpn.split(' ').forEach((token, at) => {
    if (/^\d+$/.test(token)) {
      stack = [...stack, Number(token)];
      states.push({ at, stack, did: null });
      return;
    }
    const first = stack[stack.length - 1], second = stack[stack.length - 2];
    const [left, right] = swapped ? [first, second] : [second, first], result = apply(left, token, right);
    stack = [...stack.slice(0, -2), result];
    states.push({ at, stack, did: { left, op: token, right, result } });
  });
  return states;
}
