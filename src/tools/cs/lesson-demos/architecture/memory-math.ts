// The runs of the memory demos (./memory.tsx). walk: an 8 x 8 table summed by rows or by columns through a small cache of lines
// (the least recently used goes first). write: the same writes through a write-through and a write-back cache.

export const SIZE = 8, LINE = 4, HIT_NS = 1, MISS_NS = 100;
export type Order = 'rows' | 'columns';

export interface WalkState { row: number; column: number; lines: number[]; hit: boolean | null; hits: number; misses: number; seen: (boolean | null)[] }

// The line an element of the table is in: the table's elements lie row after row, four to a line.
export const lineOf = (row: number, column: number) => Math.floor((row * SIZE + column) / LINE);

export function walkTrace(order: Order, places: number): WalkState[] {
  let lines: number[] = [], hits = 0, misses = 0, seen: (boolean | null)[] = Array.from({ length: SIZE * SIZE }, () => null);
  const states: WalkState[] = [{ row: -1, column: -1, lines, hit: null, hits, misses, seen }];
  for (let k = 0; k < SIZE * SIZE; k++) {
    const outer = Math.floor(k / SIZE), inner = k % SIZE;
    const row = order === 'rows' ? outer : inner, column = order === 'rows' ? inner : outer, line = lineOf(row, column);
    const hit = lines.includes(line);
    lines = [...lines.filter(x => x !== line), line].slice(-places);
    if (hit) hits++; else misses++;
    seen = seen.slice();
    seen[row * SIZE + column] = hit;
    states.push({ row, column, lines, hit, hits, misses, seen });
  }
  return states;
}

export const walkTime = (state: WalkState) => state.hits * HIT_NS + state.misses * MISS_NS;

// write: a cache with two places. `value` null reads the place, a number writes it. The cache holds the same in both methods; what
// differs is when the main memory gets it.
export interface WriteOp { place: string; value: number | null }
export const WRITE_RUNS = {
  same: [{ place: 'A', value: 1 }, { place: 'A', value: 2 }, { place: 'A', value: 3 }, { place: 'A', value: 4 }, { place: 'B', value: null }, { place: 'C', value: null }],
  spread: [{ place: 'A', value: 1 }, { place: 'B', value: 1 }, { place: 'C', value: 1 }, { place: 'D', value: 1 }, { place: 'A', value: null }, { place: 'B', value: null }],
} as const satisfies Record<string, readonly WriteOp[]>;
export type WriteRun = keyof typeof WRITE_RUNS;
export const PLACES = ['A', 'B', 'C', 'D'] as const;
export const CACHE_PLACES = 2;

export interface WriteState {
  op: WriteOp | null; cache: { place: string; value: number; dirty: boolean }[]; through: Record<string, number>; back: Record<string, number>;
  throughWrites: number; backWrites: number; evicted: { place: string; written: boolean } | null;
}

export function writeTrace(run: WriteRun): WriteState[] {
  const zero = () => Object.fromEntries(PLACES.map(place => [place, 0])) as Record<string, number>;
  let state: WriteState = { op: null, cache: [], through: zero(), back: zero(), throughWrites: 0, backWrites: 0, evicted: null };
  const states = [state];
  for (const op of WRITE_RUNS[run]) {
    let { cache, through, back, throughWrites, backWrites } = state, evicted: WriteState['evicted'] = null;
    let entry = cache.find(x => x.place === op.place);
    if (!entry && cache.length === CACHE_PLACES) {
      const out = cache[0];
      cache = cache.slice(1);
      if (out.dirty) { back = { ...back, [out.place]: out.value }; backWrites++; }
      evicted = { place: out.place, written: out.dirty };
    }
    entry ??= { place: op.place, value: back[op.place], dirty: false };
    if (op.value !== null) {
      entry = { place: op.place, value: op.value, dirty: true };
      through = { ...through, [op.place]: op.value };
      throughWrites++;
    }
    cache = [...cache.filter(x => x.place !== op.place), entry];
    state = { op, cache, through, back, throughWrites, backWrites, evicted };
    states.push(state);
  }
  return states;
}
