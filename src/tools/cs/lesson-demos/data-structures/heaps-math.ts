// The runs of the heaps demos (./heaps.tsx). A heap is an array whose smallest is first; positions are 1-based, as in the lesson.

export const parentOf = (i: number) => Math.floor(i / 2);
export const childrenOf = (i: number, n: number) => [2 * i, 2 * i + 1].filter(c => c <= n);

// The positions (2 and up) whose value is smaller than their parent's: where the promise of a heap is broken.
export const broken = (heap: readonly number[]) => heap.map((_, k) => k + 1).filter(i => i > 1 && heap[parentOf(i) - 1] > heap[i - 1]);
export const isHeap = (heap: readonly number[]) => broken(heap).length === 0;

// One moment of adding or taking: the array now, the element on the move (`at`), what it is compared with (`other`), the swaps so
// far, and what just happened.
export interface HeapState {
  heap: number[]; at: number | null; other: number | null; swaps: number; taken: number | null;
  what: 'start' | 'placed' | 'moved-last' | 'swapped' | 'stopped' | 'done';
}
const swap = (heap: number[], a: number, b: number) => { const next = [...heap]; [next[a - 1], next[b - 1]] = [heap[b - 1], heap[a - 1]]; return next; };

export function addTrace(start: readonly number[], value: number): HeapState[] {
  const states: HeapState[] = [{ heap: [...start], at: null, other: null, swaps: 0, taken: null, what: 'start' }];
  let heap = [...start, value], i = heap.length, swaps = 0;
  states.push({ heap, at: i, other: null, swaps, taken: null, what: 'placed' });
  while (i > 1) {
    const p = parentOf(i);
    if (heap[p - 1] <= heap[i - 1]) { states.push({ heap, at: i, other: p, swaps, taken: null, what: 'stopped' }); return states; }
    heap = swap(heap, p, i);
    swaps++;
    states.push({ heap, at: p, other: i, swaps, taken: null, what: 'swapped' });
    i = p;
  }
  states.push({ heap, at: i, other: null, swaps, taken: null, what: 'done' });
  return states;
}

// `pick`: which child the element going down is compared with. The smaller keeps the promise; the larger does not.
export function takeTrace(start: readonly number[], pick: 'smaller' | 'larger' = 'smaller'): HeapState[] {
  const states: HeapState[] = [{ heap: [...start], at: null, other: null, swaps: 0, taken: null, what: 'start' }];
  if (start.length === 0) return states;
  const taken = start[0];
  let heap = start.length === 1 ? [] : [start[start.length - 1], ...start.slice(1, -1)], i = 1, swaps = 0;
  states.push({ heap, at: heap.length ? 1 : null, other: null, swaps, taken, what: 'moved-last' });
  for (;;) {
    const children = childrenOf(i, heap.length);
    if (children.length === 0) break;
    const c = children.reduce((a, b) => (pick === 'smaller' ? heap[b - 1] < heap[a - 1] : heap[b - 1] > heap[a - 1]) ? b : a);
    if (heap[i - 1] <= heap[c - 1]) { states.push({ heap, at: i, other: c, swaps, taken, what: 'stopped' }); return states; }
    heap = swap(heap, i, c);
    swaps++;
    states.push({ heap, at: c, other: i, swaps, taken, what: 'swapped' });
    i = c;
  }
  states.push({ heap, at: heap.length ? i : null, other: null, swaps, taken, what: 'done' });
  return states;
}

// The heap as a tree for the kit's treeGraph: the keys are the positions.
export interface HeapNode { key: string; label: string; left: HeapNode | null; right: HeapNode | null }
export function heapTree(heap: readonly number[], i = 1): HeapNode | null {
  if (i > heap.length) return null;
  return { key: `${i}`, label: `${heap[i - 1]}`, left: heapTree(heap, 2 * i), right: heapTree(heap, 2 * i + 1) };
}

// The levels below the root of a heap of n elements: the most swaps adding or taking can need.
export const heightOf = (n: number) => Math.floor(Math.log2(n));

// The family of an element by its number, numbered from 1 or from 0: the formulas of the lesson.
export function family(i: number, n: number, origin: 0 | 1) {
  const inside = (k: number) => k >= origin && k < n + origin ? k : null;
  return origin === 1
    ? { parent: inside(Math.floor(i / 2)), left: inside(2 * i), right: inside(2 * i + 1) }
    : { parent: i === 0 ? null : inside(Math.floor((i - 1) / 2)), left: inside(2 * i + 1), right: inside(2 * i + 2) };
}

// What the queue demo starts with, and the heap of the slots demo.
export const LESSON_HEAP = [2, 5, 3, 9, 6, 8, 7];
export const SLOTS_HEAP = [1, 4, 2, 10, 7, 5, 3, 12, 11, 9];
