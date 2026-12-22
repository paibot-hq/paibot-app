// The arithmetic of the base demos (./bases.tsx), exact: whole numbers only, a decimal is held as thousandths or finer.

export const bitsOf = (value: number, width: number) => Array.from({ length: width }, (_, i) => Math.floor(value / 2 ** (width - 1 - i)) % 2);
export const valueOf = (bits: readonly number[]) => bits.reduce((sum, bit) => sum * 2 + bit, 0);
export const hexOf = (value: number, width: number) => value.toString(16).toUpperCase().padStart(width, '0');

// Doubling the decimal 0.xxx (`text`) over and over: each step takes out the whole part, a binary digit. `rest` is what is left, in
// units of 1 / `scale`. The run stops when nothing is left, or once the first cycle of rests has been gone through twice.
export interface DoublingRow { before: number; doubled: number; digit: number; rest: number }
export interface Doubling { scale: number; rows: DoublingRow[]; end: 'done' | 'cycle'; cycleFrom: number | null; cycleLength: number | null }

export function doubling(text: string): Doubling {
  const digits = text.split('.')[1] ?? '', scale = 10 ** digits.length;
  const rows: DoublingRow[] = [], seen = new Map<number, number>();
  let rest = Number(digits), cycleFrom: number | null = null, cycleLength: number | null = null;
  seen.set(rest, 0);
  while (rest !== 0 && (cycleFrom === null || rows.length < cycleFrom + 2 * cycleLength!)) {
    const doubled = rest * 2, digit = doubled >= scale ? 1 : 0;
    rows.push({ before: rest, doubled, digit, rest: doubled - digit * scale });
    rest = doubled - digit * scale;
    if (cycleFrom === null && seen.has(rest)) { cycleFrom = seen.get(rest)!; cycleLength = rows.length - cycleFrom; }
    seen.set(rest, rows.length);
  }
  return { scale, rows, end: rest === 0 ? 'done' : 'cycle', cycleFrom, cycleLength };
}
export const digitsOf = (run: Doubling, count = run.rows.length) => run.rows.slice(0, count).map(row => row.digit).join('');

export const DECIMALS = ['0.625', '0.1', '0.3', '0.6875'] as const;
