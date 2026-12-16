// rounding/rounding's number-line demo: rounding a whole number N to the nearest ten or hundred (`unit` 10 or 100), the
// middle going up.

// The "round" numbers either side of N: A ≤ N < B = A + unit.
export const lowerEnd = (n: number, unit: number) => Math.floor(n / unit) * unit;

export const roundTo = (n: number, unit: number) => (n - lowerEnd(n, unit) >= unit / 2 ? lowerEnd(n, unit) + unit : lowerEnd(n, unit));

// The digit looked at: the one just below the place kept (the ones digit for tens, the tens digit for hundreds).
export const lookedDigit = (n: number, unit: number) => Math.floor(n / (unit / 10)) % 10;

export type RoundCase = 'same' | 'down' | 'middle' | 'up';
export function roundCase(n: number, unit: number): RoundCase {
  const a = lowerEnd(n, unit);
  if (n === a) return 'same';
  if (n - a === unit / 2) return 'middle';
  return n - a > unit / 2 ? 'up' : 'down';
}

// The interval to draw after N moved: the one it was in if N is still in it (N = B is allowed while dragging),
// otherwise the one around N.
export function intervalFor(n: number, unit: number, a: number, dragging: boolean): number {
  if (n >= a && (n < a + unit || (dragging && n === a + unit))) return a;
  return lowerEnd(n, unit);
}
