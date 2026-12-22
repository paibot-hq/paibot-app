// The counts behind the complexity demos (./complexity.tsx): one square a comparison, and how many items fit in a time.

export type Work = 'each' | 'pairs' | 'halving';

// The squares of a job over n people: `did` is a unit of work, the rest only shows what is left at that point. Rows and columns from 1.
export interface Square { row: number; col: number; did: boolean }
export function squares(work: Work, n: number): Square[] {
  const out: Square[] = [];
  if (work === 'each') for (let col = 1; col <= n; col++) out.push({ row: 1, col, did: true });
  if (work === 'pairs') for (let row = 1; row < n; row++) for (let col = row + 1; col <= n; col++) out.push({ row, col, did: true });
  if (work === 'halving') for (let left = n, row = 1; left >= 1; left = Math.floor(left / 2), row++) for (let col = 1; col <= left; col++) out.push({ row, col, did: col === 1 });
  return out;
}
export const countOf = (work: Work, n: number) => work === 'each' ? n : work === 'pairs' ? n * (n - 1) / 2 : Math.floor(Math.log2(n)) + 1;

// How many items each growth can take when `steps` steps can be done.
export type Growth = 'n' | 'nlogn' | 'n2' | '2n';
export const stepsFor: Record<Growth, (n: number) => number> = { n: n => n, nlogn: n => n * Math.log2(n), n2: n => n * n, '2n': n => 2 ** n };
export function mostItems(growth: Growth, steps: number): number {
  const f = stepsFor[growth];
  let low = 1, high = 2;
  while (f(high) <= steps) { low = high; high *= 2; }
  while (high - low > 1) { const mid = Math.floor((low + high) / 2); if (f(mid) <= steps) low = mid; else high = mid; }
  return low;
}
// The computer of the lesson: ten million steps a second.
export const STEPS_A_SECOND = 10_000_000;

// 1234567 as 約123万: whole numbers up to five digits, then three digits and 万, 億 or 兆.
export function inJapanese(value: number): string {
  if (value < 100_000) return value.toLocaleString('ja-JP');
  const [unit, name] = value >= 1e12 ? [1e12, '兆'] as const : value >= 1e8 ? [1e8, '億'] as const : [1e4, '万'] as const;
  const x = value / unit;
  return `${Number(x >= 100 ? Math.round(x) : x.toPrecision(3)).toLocaleString('ja-JP')}${name}`;
}
