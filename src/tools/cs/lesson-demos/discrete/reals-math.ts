// The arithmetic of the demos of the real numbers (./reals.tsx): sixteen-bit floating point (IEEE 754 binary16) and a calculator
// that keeps four significant digits.

export const EXPONENT_BITS = 5, FRACTION_BITS = 10, BIAS = 15;
const ONE = 2 ** FRACTION_BITS, TOP = 2 ** EXPONENT_BITS - 1;

export interface Half { sign: 0 | 1; exponent: number; fraction: number }
export const partsOf = (bits: readonly number[]): Half => {
  const whole = (from: number, to: number) => bits.slice(from, to).reduce((sum, bit) => sum * 2 + bit, 0);
  return { sign: bits[0] === 1 ? 1 : 0, exponent: whole(1, 1 + EXPONENT_BITS), fraction: whole(1 + EXPONENT_BITS, 1 + EXPONENT_BITS + FRACTION_BITS) };
};
export const bitsOfHalf = ({ sign, exponent, fraction }: Half) => {
  const write = (value: number, width: number) => Array.from({ length: width }, (_, i) => Math.floor(value / 2 ** (width - 1 - i)) % 2);
  return [sign, ...write(exponent, EXPONENT_BITS), ...write(fraction, FRACTION_BITS)];
};

export type HalfKind = 'normal' | 'subnormal' | 'zero' | 'infinity' | 'nan';
export const kindOf = ({ exponent, fraction }: Half): HalfKind =>
  exponent === TOP ? (fraction === 0 ? 'infinity' : 'nan') : exponent > 0 ? 'normal' : fraction === 0 ? 'zero' : 'subnormal';
export function valueOf(half: Half): number {
  const kind = kindOf(half), sign = half.sign ? -1 : 1;
  if (kind === 'nan') return NaN;
  if (kind === 'infinity') return sign * Infinity;
  return sign * (kind === 'normal' ? ONE + half.fraction : half.fraction) * 2 ** (Math.max(half.exponent, 1) - BIAS - FRACTION_BITS);
}
// The distance to the next number away from 0 (null for infinity and NaN, which have none).
export const gapOf = (half: Half) => half.exponent === TOP ? null : 2 ** (Math.max(half.exponent, 1) - BIAS - FRACTION_BITS);

// The nearest sixteen-bit number to x (a tie goes to the even fraction).
export function nearestHalf(x: number): Half {
  const sign = x < 0 ? 1 : 0, size = Math.abs(x);
  const exponent = Math.max(1, size === 0 ? 1 : Math.floor(Math.log2(size)) + BIAS), scaled = size / 2 ** (exponent - BIAS - FRACTION_BITS);
  const low = Math.floor(scaled), rest = scaled - low, whole = rest > 0.5 || (rest === 0.5 && low % 2 === 1) ? low + 1 : low;
  if (whole < ONE) return { sign, exponent: 0, fraction: whole };
  if (whole === 2 * ONE) return exponent + 1 >= TOP ? { sign, exponent: TOP, fraction: 0 } : { sign, exponent: exponent + 1, fraction: 0 };
  return exponent >= TOP ? { sign, exponent: TOP, fraction: 0 } : { sign, exponent, fraction: whole - ONE };
}
// One step away from 0: the next pattern. Past the largest number it is infinity, and there it stays.
export function nextHalf(half: Half): Half {
  if (half.exponent === TOP) return half;
  return half.fraction + 1 < ONE ? { ...half, fraction: half.fraction + 1 } : { ...half, exponent: half.exponent + 1, fraction: 0 };
}

// 1000 and ten small numbers, added one at a time on a calculator with four significant digits. All in tenths, so nothing here is
// rounded but what the calculator rounds: from 1000.0 up the last tenth is lost (half a unit goes up).
export const BIG = 10000, TIMES = 10;
export const keepFour = (tenths: number) => tenths < BIG ? tenths : Math.floor((tenths + 5) / 10) * 10;
export interface AddRow { sum: number; added: number; exact: number; kept: number }
export function additions(small: number, order: 'big-first' | 'small-first'): AddRow[] {
  const parts = Array.from({ length: TIMES }, () => small), all = order === 'big-first' ? [BIG, ...parts] : [...parts, BIG];
  let sum = all[0];
  return all.slice(1).map(added => { const row = { sum, added, exact: sum + added, kept: keepFour(sum + added) }; sum = row.kept; return row; });
}
export const trueSum = (small: number) => BIG + TIMES * small;
