// The logic of the lists demos (./lists.tsx): the arrows of a linked list as they are rewired one at a time, and the same
// insertion or reading done on an array and on a linked list, a step a state.

// relink: A→B→C→D, and X waiting to go in between B and C (or C to be taken out). `next` is where each element's arrow points.
export type Links = Readonly<Record<string, string | null>>;
export const CHAIN: Links = { A: 'B', B: 'C', C: 'D', D: null, X: null };
export type LinkOp = 'x-next' | 'b-next' | 'skip';

export function relink(next: Links, op: LinkOp): Links {
  if (op === 'x-next') return { ...next, X: next.B };
  if (op === 'b-next') return { ...next, B: 'X' };
  return { ...next, B: next.C };
}

// Following the arrows from A: what is reached, and whether the walk comes back to where it has been (then it never ends).
export function walk(next: Links): { order: string[]; loop: boolean } {
  const order: string[] = [];
  let at: string | null = 'A';
  while (at !== null) {
    if (order.includes(at)) return { order, loop: true };
    order.push(at);
    at = next[at];
  }
  return { order, loop: false };
}
export const lost = (next: Links) => ['A', 'B', 'C', 'D'].filter(id => !walk(next).order.includes(id));

// race: one step is a value moved or written, an element looked at, or an arrow set.
export type RaceOp = 'front' | 'middle' | 'end' | 'read';
export const SONGS = ['A', 'B', 'C', 'D', 'E', 'F'];

// The position (from 1) each operation is about, among n elements.
export const placeOf = (op: RaceOp, n: number) => op === 'front' ? 1 : op === 'end' ? n + 1 : Math.floor(n / 2) + 1;
export const arrayCost = (op: RaceOp, n: number) => op === 'read' ? 1 : n - placeOf(op, n) + 1 + 1;
export const listCost = (op: RaceOp, n: number) => op === 'read' ? placeOf(op, n) : placeOf(op, n) - 1 + 2;

export interface ArrayState { slots: (string | null)[]; at: number | null; act: 'start' | 'move' | 'write' | 'read' }
export function arrayRun(op: RaceOp, items: readonly string[] = SONGS): ArrayState[] {
  const k = placeOf(op, items.length);
  let slots: (string | null)[] = op === 'read' ? [...items] : [...items, null];
  const states: ArrayState[] = [{ slots, at: null, act: 'start' }];
  if (op === 'read') return [...states, { slots, at: k, act: 'read' }];
  for (let i = items.length; i >= k; i--) {
    slots = slots.map((x, j) => j === i ? slots[i - 1] : j === i - 1 ? null : x);
    states.push({ slots, at: i + 1, act: 'move' });
  }
  return [...states, { slots: slots.map((x, j) => j === k - 1 ? 'X' : x), at: k, act: 'write' }];
}

// `order` is what the arrows reach; `held`: X has its own arrow set but nothing points at it yet. `at` is a place in `order`.
export interface ListState { order: string[]; held: 'none' | 'waiting' | 'linked'; at: number | null; act: 'start' | 'look' | 'x-next' | 'prev-next' }
export function listRun(op: RaceOp, items: readonly string[] = SONGS): ListState[] {
  const k = placeOf(op, items.length), order = [...items], held = op === 'read' ? 'none' as const : 'waiting' as const;
  const states: ListState[] = [{ order, held, at: null, act: 'start' }];
  for (let i = 1; i <= (op === 'read' ? k : k - 1); i++) states.push({ order, held, at: i, act: 'look' });
  if (op === 'read') return states;
  states.push({ order, held: 'linked', at: k > 1 ? k - 1 : null, act: 'x-next' });
  states.push({ order: [...items.slice(0, k - 1), 'X', ...items.slice(k - 1)], held: 'none', at: k, act: 'prev-next' });
  return states;
}
