// expression/distribute's area demo: a(b + c) = ab + ac as a rectangle a tall, b + c wide, cut in two.

export const MIN = 1, MAX = 9, X_LENGTH = 5;
export const UNIT = 17; // px a unit

// The two lines under the figure: with numbers, and with x for b.
export function distributeText(a: number, b: number | 'x', c: number) {
  if (b === 'x') {
    const ax = a === 1 ? 'x' : `${a}x`;
    return { top: `${a}(x + ${c}) = ${ax} + ${a * c}`, bottom: null };
  }
  return { top: `${a} × (${b} + ${c}) = ${a * (b + c)}`, bottom: `${a}×${b} + ${a}×${c} = ${a * b} + ${a * c} = ${a * b + a * c}` };
}
