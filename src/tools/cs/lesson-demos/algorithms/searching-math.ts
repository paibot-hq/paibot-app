// The runs of the searching demos (./searching.tsx): each comparison is a state. Positions are 1-based, as in the lesson.

export interface SearchState { low: number; high: number; mid: number | null; looked: number; result: 'going' | 'found' | 'missing' }

export function linearTrace(data: readonly number[], target: number): SearchState[] {
  const states: SearchState[] = [{ low: 1, high: data.length, mid: null, looked: 0, result: 'going' }];
  for (let i = 1; i <= data.length; i++) {
    const found = data[i - 1] === target;
    states.push({ low: i, high: data.length, mid: i, looked: i, result: found ? 'found' : i === data.length ? 'missing' : 'going' });
    if (found) break;
  }
  return states;
}

export function binaryTrace(data: readonly number[], target: number): SearchState[] {
  const states: SearchState[] = [{ low: 1, high: data.length, mid: null, looked: 0, result: 'going' }];
  let low = 1, high = data.length, looked = 0;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2), value = data[mid - 1];
    looked++;
    if (value === target) { states.push({ low, high, mid, looked, result: 'found' }); return states; }
    states.push({ low, high, mid, looked, result: value < target ? (mid + 1 > high ? 'missing' : 'going') : (low > mid - 1 ? 'missing' : 'going') });
    if (value < target) low = mid + 1; else high = mid - 1;
  }
  return states;
}

// The most comparisons a search of n items can take.
export const worstLinear = (n: number) => n;
export const worstBinary = (n: number) => Math.floor(Math.log2(n)) + 1;

export const SORTED = [3, 7, 12, 18, 21, 26, 30, 35, 41, 48, 52, 60, 66, 73, 80];
export const SHUFFLED = [41, 7, 66, 18, 52, 3, 80, 35, 21, 60, 12, 73, 30, 48, 26];
