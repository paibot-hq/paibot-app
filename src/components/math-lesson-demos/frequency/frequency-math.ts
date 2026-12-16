// frequency/frequency's bin-width demo: the 20 commute times, their classes "a min or more, less than b" from 0, and the
// frequency polygon through the bars' midpoints, down to 0 at the empty class on each side.

export const DATA = [12, 5, 8, 21, 15, 4, 9, 10, 18, 7, 2, 14, 6, 19, 12, 8, 24, 11, 16, 4];
export const WIDTHS = [2, 5, 10] as const;
export type Width = (typeof WIDTHS)[number];

// Classes from `start`, `width` wide, enough to hold the largest value; a value on a boundary is in the upper class.
export function classes(data: readonly number[], start: number, width: number) {
  const max = Math.max(...data);
  const count = Math.floor((max - start) / width) + 1;
  return Array.from({ length: count }, (_, i) => {
    const lo = start + i * width, hi = lo + width;
    const members = data.filter(v => v >= lo && v < hi).sort((a, b) => a - b);
    return { lo, hi, count: members.length, members };
  });
}
export const classIndex = (v: number, start: number, width: number) => Math.floor((v - start) / width);

// The polygon's points [x, frequency]: the midpoints, with an empty class added on each side.
export function polygon(cls: readonly { lo: number; hi: number; count: number }[]) {
  const w = cls[0].hi - cls[0].lo;
  return [[cls[0].lo - w / 2, 0], ...cls.map(c => [(c.lo + c.hi) / 2, c.count]), [cls[cls.length - 1].hi + w / 2, 0]] as [number, number][];
}
