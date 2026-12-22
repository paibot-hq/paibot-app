// The runs of the numeric demos (./numeric.tsx).

// -- the largest squares cut from a rectangle: Euclid's algorithm ------------------------------------------------------------------

export interface Square { x: number; y: number; size: number }
export interface TileStep { long: number; short: number; quotient: number; rest: number; squares: readonly Square[]; left: { x: number; y: number; w: number; h: number } | null }

// A floor of w by h: as many of the largest squares as fit, then the same with the strip that is left.
export function tileSteps(a: number, b: number): TileStep[] {
  let left = { x: 0, y: 0, w: Math.max(a, b), h: Math.min(a, b) };
  const steps: TileStep[] = [];
  while (left.w > 0 && left.h > 0) {
    const { x, y, w, h } = left, wide = w >= h, long = Math.max(w, h), short = Math.min(w, h);
    const quotient = Math.floor(long / short), rest = long % short;
    const squares = Array.from({ length: quotient }, (_, k) => ({ x: wide ? x + k * short : x, y: wide ? y : y + k * short, size: short }));
    left = wide ? { x: x + quotient * short, y, w: rest, h } : { x, y: y + quotient * short, w, h: rest };
    steps.push({ long, short, quotient, rest, squares, left: rest ? left : null });
  }
  return steps;
}

// -- a square root by Newton's method ------------------------------------------------------------------------------------------------

export interface NewtonStep { x: number; next: number; error: number }
export const newtonNext = (x: number, a: number) => (x + a / x) / 2;
// From `start` until the value is within `within` of the root.
export function newtonRun(a: number, start: number, within = 1e-9): NewtonStep[] {
  const root = Math.sqrt(a), steps: NewtonStep[] = [];
  let x = start;
  do {
    const next = newtonNext(x, a);
    steps.push({ x, next, error: Math.abs(next - root) });
    x = next;
  } while (Math.abs(x - root) > within && steps.length < 40);
  return steps;
}
// How many halvings of an interval holding the root bring it (its width) within the same error.
export function halvings(a: number, error: number): number {
  let width = Math.max(1, a), count = 0;
  while (width > error) { width /= 2; count++; }
  return count;
}
// The first digits of a value that are already the root's, as written with `digits` decimals.
export function agreed(value: number, root: number, digits = 9): [string, string] {
  const [a, b] = [value.toFixed(digits), root.toFixed(digits)];
  let k = 0;
  while (k < a.length && a.length === b.length && a[k] === b[k]) k++;
  return [a.slice(0, k), a.slice(k)];
}
// 0.0000021 → "2.1×10⁻⁶"; from 0.001 up, as it is.
export function errorText(x: number): string {
  if (x === 0) return '0';
  if (x >= 0.001) return x >= 10 ? x.toFixed(1) : x.toPrecision(2);
  const [head, tail] = x.toExponential(1).split('e-');
  return `${head}×10⁻${[...tail].map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]).join('')}`;
}
