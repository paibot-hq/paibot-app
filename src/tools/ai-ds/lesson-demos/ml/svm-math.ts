// The numbers behind ml/svm's margin-line demo (./svm.tsx), apart so that the tests can check them (../../svm-demo.test.mjs).
// The points are held as 10 × integers (x = 2 → 20). The boundary is held as 20 × an integer (x = 3.5 → 70), so that the
// best boundary, halfway between two points, is always one of its values even when that is a half step of the 0.1 grid
// (2.1 and 5 → 3.55); every comparison ("on a point", "on the wrong side", "the largest margin") is between integers.

export const NEG10 = [10, 20] as const; // class −1 at x = 1, 2
export const POS10 = [50, 60] as const; // class +1 at x = 5, 6
export const START_B20 = 50; // boundary at x = 2.5
export const B20_MIN = 0, B20_MAX = 140; // the boundary slider: 0 to 7
export const P10_MIN = -5, P10_MAX = 75; // a point: −0.5 to 7.5

export type State = 'ok' | 'onPoint' | 'misclassified';

export interface Margin {
  state: State;
  left20: number; // distance (× 20) from the boundary to the nearest class −1 point
  right20: number; // the same for class +1
  margin20: number; // the smaller (0 when on a point; meaningful only when state is 'ok' or 'onPoint')
  best: boolean; // the largest margin there is (the hard-margin solution)
  supports: { neg: number[]; pos: number[] }; // indices of the support vectors, when best
}

const minDist = (points: readonly number[], b20: number) => points.length ? Math.min(...points.map(p => Math.abs(2 * p - b20))) : Infinity;

// The best boundary (× 20): halfway between the largest class −1 point and the smallest class +1 point; null when they cannot
// be split by one point (class −1's largest ≥ class +1's smallest).
export function bestBoundary20(neg: readonly number[], pos: readonly number[]) {
  if (!neg.length || !pos.length) return null;
  const a = Math.max(...neg), c = Math.min(...pos);
  return a >= c ? null : a + c;
}

export function margin(neg: readonly number[], pos: readonly number[], b20: number): Margin {
  const left20 = minDist(neg, b20), right20 = minDist(pos, b20);
  const none = { neg: [] as number[], pos: [] as number[] };
  if ([...neg, ...pos].some(p => 2 * p === b20)) return { state: 'onPoint', left20, right20, margin20: 0, best: false, supports: none };
  if (neg.some(p => 2 * p > b20) || pos.some(p => 2 * p < b20)) {
    return { state: 'misclassified', left20, right20, margin20: Math.min(left20, right20), best: false, supports: none };
  }
  const best = bestBoundary20(neg, pos) === b20;
  const supports = best
    ? { neg: neg.flatMap((p, i) => 2 * p === b20 - left20 ? [i] : []), pos: pos.flatMap((p, i) => 2 * p === b20 + right20 ? [i] : []) }
    : none;
  return { state: 'ok', left20, right20, margin20: Math.min(left20, right20), best, supports };
}

export const clampB20 = (x: number) => Math.min(B20_MAX, Math.max(B20_MIN, Math.round(x)));
export const clampP10 = (x: number) => Math.min(P10_MAX, Math.max(P10_MIN, Math.round(x)));

// A length or position held as 20 × an integer, as text: one decimal (2.5), two only on a half step (3.55).
export function show20(x20: number) {
  const digits = x20 % 2 === 0 ? 1 : 2;
  const v = x20 / 20;
  return (Math.abs(v) < 1e-12 ? 0 : v).toFixed(digits).replace('-', '−');
}
