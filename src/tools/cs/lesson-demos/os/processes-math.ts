// The processes demos' logic (./processes.tsx): three processes on one CPU moving between the three states, and two workers that
// share one process or have one each.

export type Name = 'A' | 'B' | 'C';
export type Move = 'dispatch' | 'timeout' | 'request' | 'done';
export type Event = { kind: 'timeout' } | { kind: 'request' } | { kind: 'done'; who: Name } | { kind: 'jump' };
// `moves`: the transitions of the last event, in order; `refused`: a waiting process was asked to run at once.
export interface Board { running: Name | null; ready: readonly Name[]; waiting: readonly Name[]; moves: readonly { move: Move; who: Name }[]; refused: Name | null }

export const BOARD: Board = { running: 'A', ready: ['B', 'C'], waiting: [], moves: [], refused: null };

// The CPU never stays free while someone is ready: the head of the queue takes it.
function dispatch(s: Board): Board {
  if (s.running !== null || s.ready.length === 0) return s;
  const [who, ...ready] = s.ready;
  return { ...s, running: who, ready, moves: [...s.moves, { move: 'dispatch', who }] };
}
export function happen(board: Board, event: Event): Board {
  const s: Board = { ...board, moves: [], refused: null };
  if (event.kind === 'jump') return s.waiting.length ? { ...s, refused: s.waiting[0] } : s;
  if (event.kind === 'done') return s.waiting.includes(event.who)
    ? dispatch({ ...s, waiting: s.waiting.filter(who => who !== event.who), ready: [...s.ready, event.who], moves: [{ move: 'done', who: event.who }] }) : s;
  if (s.running === null) return s;
  const who = s.running;
  return dispatch(event.kind === 'timeout'
    ? { ...s, running: null, ready: [...s.ready, who], moves: [{ move: 'timeout', who }] }
    : { ...s, running: null, waiting: [...s.waiting, who], moves: [{ move: 'request', who }] });
}

// Two workers. As threads of one process they add to the same `count`; as processes each has a copy. `own` is what each keeps on
// its stack. A crash takes the whole process.
export type Kind = 'threads' | 'processes';
export interface Pair { count: readonly [number, number]; own: readonly [number, number]; alive: readonly [boolean, boolean]; last: { who: 0 | 1; did: 'add' | 'crash' } | null }
export const PAIR: Pair = { count: [0, 0], own: [0, 0], alive: [true, true], last: null };
const at = <T>(pair: readonly [T, T], who: 0 | 1, value: T): readonly [T, T] => who === 0 ? [value, pair[1]] : [pair[0], value];

export function add(p: Pair, who: 0 | 1, kind: Kind): Pair {
  if (!p.alive[who]) return p;
  const next = p.count[who] + 1;
  return { ...p, count: kind === 'threads' ? [next, next] : at(p.count, who, next), own: at(p.own, who, p.own[who] + 1), last: { who, did: 'add' } };
}
export function crash(p: Pair, who: 0 | 1, kind: Kind): Pair {
  return p.alive[who] ? { ...p, alive: kind === 'threads' ? [false, false] : at(p.alive, who, false), last: { who, did: 'crash' } } : p;
}

// The share of the time left for real work when every slice of `q` is followed by a switch of `s`.
export const useful = (q: number, s: number) => q / (q + s);
