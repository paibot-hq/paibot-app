// The logic of the maintenance demos (./maintenance.tsx).

// merge: a shop's notice of five lines, changed by two people from the same version. Each can change each line in one way of their own.
export const BASE = ['青空カフェ', '18時まで', '珈琲 400円', 'ケーキ500円', '月曜は休み'] as const;
export const MINE = ['あおぞら', '20時まで', '珈琲 450円', 'ケーキ550円', '火曜は休み'] as const;
export const YOURS = ['青空 駅前店', '19時まで', '珈琲 420円', 'ケーキ480円', '火曜は休み'] as const;
export type From = 'base' | 'mine' | 'yours' | 'both' | 'conflict';
export interface Merged { text: string | null; from: From }
export function mergeLine(base: string, mine: string, yours: string): Merged {
  if (mine === yours) return { text: mine, from: mine === base ? 'base' : 'both' };
  if (yours === base) return { text: mine, from: 'mine' };
  if (mine === base) return { text: yours, from: 'yours' };
  return { text: null, from: 'conflict' };
}
export const merge = (mine: readonly boolean[], yours: readonly boolean[]): Merged[] =>
  BASE.map((line, k) => mergeLine(line, mine[k] ? MINE[k] : line, yours[k] ? YOURS[k] : line));

// bisect: sixteen changes since the last version known to work; from the culprit on, every version fails.
export const CHANGES = 16;
export const CULPRITS = [11, 3, 16] as const;
export interface Search { good: number; bad: number; tried: readonly number[] }
export const START: Search = { good: 0, bad: CHANGES, tried: [] };
export const middle = ({ good, bad }: Search) => Math.floor((good + bad) / 2);
export const suspects = ({ good, bad }: Search) => bad - good;
export function tryVersion(search: Search, version: number, culprit: number): Search {
  if (version <= search.good || version >= search.bad) return search;
  const tried = [...search.tried, version];
  return version >= culprit ? { good: search.good, bad: version, tried } : { good: version, bad: search.bad, tried };
}
