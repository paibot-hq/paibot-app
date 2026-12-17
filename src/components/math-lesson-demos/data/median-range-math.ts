// data/median-range's pull-mean demo: four readers fixed at 2, 3, 3, 4 books and a fifth moved from 4 to 30.

export const FIXED = [2, 3, 3, 4];
export const values = (fifth: number) => [...FIXED, fifth];
export const mean = (v: readonly number[]) => v.reduce((s, x) => s + x, 0) / v.length;
export function median(v: readonly number[]) {
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export const tenths = (x: number) => String(Math.round(x * 10) / 10);
