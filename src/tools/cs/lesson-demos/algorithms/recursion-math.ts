// The runs of the recursion demos (./recursion.tsx): the calls of a factorial or a Fibonacci number as they are made and return,
// and the moves of the Tower of Hanoi with the calls that ask for each.

export type Fn = 'fact' | 'fib';
export interface Call { key: string; n: number; parent: string | null; value: number; base: boolean; known: boolean; left?: Call; right?: Call }
// A state of the run: the keys of the calls waiting (the last is the one running), of those that have returned, and what just happened.
export interface CallState { waiting: string[]; returned: string[]; called: number; event: 'call' | 'return'; key: string }
export interface CallRun { root: Call; calls: Call[]; states: CallState[] }

export function callRun(fn: Fn, n: number, memo = false): CallRun {
  const calls: Call[] = [], states: CallState[] = [], waiting: string[] = [], returned: string[] = [], table = new Map<number, number>();
  const push = (event: CallState['event'], key: string) => states.push({ waiting: [...waiting], returned: [...returned], called: calls.length, event, key });
  const run = (k: number, parent: string | null): Call => {
    const call: Call = { key: `${calls.length}`, n: k, parent, value: 0, base: fn === 'fact' ? k === 0 : k <= 1, known: memo && table.has(k) };
    calls.push(call);
    waiting.push(call.key);
    push('call', call.key);
    if (call.known) call.value = table.get(k) ?? 0;
    else if (call.base) call.value = fn === 'fact' ? 1 : k;
    else {
      call.left = run(k - 1, call.key);
      if (fn === 'fib') call.right = run(k - 2, call.key);
      call.value = fn === 'fact' ? k * call.left.value : call.left.value + (call.right?.value ?? 0);
    }
    if (memo && !call.base) table.set(k, call.value);
    waiting.pop();
    returned.push(call.key);
    push('return', call.key);
    return call;
  };
  const root = run(n, null);
  return { root, calls, states };
}

export const PEGS = ['A', 'B', 'C'] as const;
export type Pegs = number[][];
export const startPegs = (n: number): Pegs => [Array.from({ length: n }, (_, k) => n - k), [], []];
export type Verdict = 'ok' | 'empty' | 'too-big';
// Whether the top disc of peg `from` may go onto peg `to`.
export function canMove(pegs: Pegs, from: number, to: number): Verdict {
  const disc = pegs[from].at(-1), under = pegs[to].at(-1);
  return disc === undefined ? 'empty' : under !== undefined && under < disc ? 'too-big' : 'ok';
}
export function moveDisc(pegs: Pegs, from: number, to: number): Pegs {
  const next = pegs.map(peg => [...peg]), disc = next[from].pop();
  if (disc !== undefined) next[to].push(disc);
  return next;
}

// What a call was asked to do: move `count` discs from one peg to another.
export interface Ask { count: number; from: number; to: number }
export interface HanoiState { pegs: Pegs; asks: Ask[]; disc: number | null; from: number; to: number }
export function hanoiRun(n: number): HanoiState[] {
  let pegs = startPegs(n);
  const states: HanoiState[] = [{ pegs, asks: [{ count: n, from: 0, to: 2 }], disc: null, from: 0, to: 2 }], asks: Ask[] = [];
  const move = (count: number, from: number, to: number, via: number) => {
    if (count === 0) return;
    asks.push({ count, from, to });
    move(count - 1, from, via, to);
    const disc = pegs[from][pegs[from].length - 1];
    pegs = moveDisc(pegs, from, to);
    states.push({ pegs, asks: [...asks], disc, from, to });
    move(count - 1, via, to, from);
    asks.pop();
  };
  move(n, 0, 2, 1);
  return states;
}
export const fewestMoves = (n: number) => 2 ** n - 1;
