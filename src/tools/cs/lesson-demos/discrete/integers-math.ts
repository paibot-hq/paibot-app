// The arithmetic of the integer demos (./integers.tsx): bit patterns as whole numbers 0 .. 2^n - 1, and the two ways to read them.

export type Reading = 'unsigned' | 'signed';
export const read = (pattern: number, bits: number, reading: Reading) => reading === 'signed' && pattern >= 2 ** (bits - 1) ? pattern - 2 ** bits : pattern;
export const patternOf = (value: number, bits: number) => ((value % 2 ** bits) + 2 ** bits) % 2 ** bits;
export const bitsOf = (pattern: number, bits: number) => Array.from({ length: bits }, (_, i) => Math.floor(pattern / 2 ** (bits - 1 - i)) % 2);
export const textOf = (pattern: number, bits: number) => bitsOf(pattern, bits).join('');

// `delta` steps round the ring of 16 patterns. `crossed`: the border between the largest and the smallest value was passed, so what
// is read differs from the true sum by 16.
export interface Move { before: number; truth: number; after: number; crossed: boolean }
export const RING_BITS = 4;
export function moveOf(from: number, delta: number, reading: Reading): Move {
  const before = read(from, RING_BITS, reading), after = read(patternOf(from + delta, RING_BITS), RING_BITS, reading);
  return { before, truth: before + delta, after, crossed: before + delta !== after };
}

export type ShiftKind = 'left' | 'logical' | 'arithmetic';
export interface Shift { kind: ShiftKind; from: number; to: number; out: number; into: number }
export const SHIFT_BITS = 8;
export function shiftOf(pattern: number, kind: ShiftKind): Shift {
  const bits = bitsOf(pattern, SHIFT_BITS);
  const into = kind === 'arithmetic' ? bits[0] : 0, out = kind === 'left' ? bits[0] : bits[SHIFT_BITS - 1];
  const next = kind === 'left' ? [...bits.slice(1), into] : [into, ...bits.slice(0, -1)];
  return { kind, from: pattern, to: next.reduce((sum, bit) => sum * 2 + bit, 0), out, into };
}
