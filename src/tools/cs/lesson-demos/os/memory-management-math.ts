// The runs of the memory management demos (./memory-management.tsx): an address looked up in a page table (translate), and pages
// brought into a few frames, one reference a state (replace).

// translate: pages of 1,000 addresses, so that the page number and the offset can be read off the digits.
export const PAGE = 1000;
// The frame each page is in; null: not in the main memory.
export const TABLE: readonly (number | null)[] = [3, null, 1, 5, null, 0];
// Six frames; those no page of this table is in hold another program's pages, and `SPARE` names the ones that can be taken over.
export const FRAMES = 6;
export const SPARE = [2, 4] as const;
export interface Lookup { page: number; offset: number; frame: number | null; physical: number | null }
export function translate(address: number, table: readonly (number | null)[] = TABLE, size = PAGE): Lookup {
  const page = Math.floor(address / size), offset = address % size, frame = table[page] ?? null;
  return { page, offset, frame, physical: frame === null ? null : frame * size + offset };
}

// The table after the page has been brought into the first frame that can still be taken over.
export function bringIn(table: readonly (number | null)[], page: number): readonly (number | null)[] {
  const frame = SPARE.find(f => !table.includes(f));
  return frame === undefined || table[page] !== null ? table : table.map((f, p) => p === page ? frame : f);
}

export type Policy = 'fifo' | 'lru' | 'opt';
export interface FrameState {
  // The reference just made (its place in the list; null before the first), the pages in the frames, whether it was a fault, the frame
  // it is in now, the page that had to go, and the faults so far.
  at: number | null; frames: readonly (number | null)[]; fault: boolean; slot: number | null; out: number | null; faults: number;
}
export function pagingTrace(refs: readonly number[], count: number, policy: Policy): FrameState[] {
  let frames: (number | null)[] = Array(count).fill(null), faults = 0;
  const came: number[] = Array(count).fill(-1), used: number[] = Array(count).fill(-1);
  const states: FrameState[] = [{ at: null, frames, fault: false, slot: null, out: null, faults: 0 }];
  // When a page is asked for next: never is the furthest.
  const next = (page: number | null, after: number) => { const k = refs.indexOf(page ?? -1, after + 1); return k < 0 ? Infinity : k; };
  const lowest = (values: readonly number[]) => values.indexOf(Math.min(...values));
  refs.forEach((page, at) => {
    let slot = frames.indexOf(page), out: number | null = null;
    const fault = slot < 0;
    if (fault) {
      faults++;
      slot = frames.indexOf(null);
      if (slot < 0) {
        slot = lowest(policy === 'fifo' ? came : policy === 'lru' ? used : frames.map(p => -next(p, at)));
        out = frames[slot];
      }
      frames = frames.map((p, k) => k === slot ? page : p);
      came[slot] = at;
    }
    used[slot] = at;
    states.push({ at, frames, fault, slot, out, faults });
  });
  return states;
}
export const faultsOf = (refs: readonly number[], count: number, policy: Policy) => pagingTrace(refs, count, policy).at(-1)!.faults;

export const RUNS = {
  // Bélády's: first in, first out faults more with four frames than with three.
  odd: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5],
  // A page used again and again among others: what the least recently used rule is good at.
  often: [1, 2, 3, 1, 4, 1, 5, 1, 2, 1, 3, 1],
  // A walk round four pages: with three frames the least recently used page is always the next one asked for.
  round: [1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4],
} as const satisfies Record<string, readonly number[]>;
export type RunName = keyof typeof RUNS;
