// graphs/histogram's bin-width demo: the 24 softball throws (m) in classes from 10 m, "a or more, less than b".

export const DATA = [12, 14, 15, 17, 18, 19, 19, 20, 21, 21, 22, 23, 23, 24, 24, 25, 26, 27, 28, 29, 29, 30, 32, 34];
export const WIDTHS = [2, 5, 10] as const;
export const START = 10;

export function classes(width: number) {
  const max = Math.max(...DATA);
  const count = Math.floor((max - START) / width) + 1;
  return Array.from({ length: count }, (_, i) => {
    const lo = START + i * width, hi = lo + width;
    const members = DATA.filter(v => v >= lo && v < hi);
    return { lo, hi, count: members.length, members };
  });
}
// The top of the vertical axis: the largest frequency rounded up to an even number.
export const yTop = (width: number) => { const m = Math.max(...classes(width).map(c => c.count)); return Math.ceil(m / 2) * 2; };
