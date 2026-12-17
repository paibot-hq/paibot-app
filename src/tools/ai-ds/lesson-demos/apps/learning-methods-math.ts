// The numbers behind apps/learning-methods' demos (./learning-methods.tsx), apart so that the tests can check them
// (../../learning-methods-demo.test.mjs): uncertainty sampling for active learning, and the triplet loss.

export type Criterion = 'least' | 'margin' | 'entropy';

// 1 − the largest probability.
export const leastConfidence = (p: readonly number[]) => 1 - Math.max(...p);
// The largest probability minus the second largest.
export function margin(p: readonly number[]) {
  const [a, b] = [...p].sort((x, y) => y - x);
  return a - (b ?? 0);
}
// −Σ p ln p (natural log), a term with p = 0 counted as 0.
export const entropy = (p: readonly number[]) => -p.reduce((sum, x) => sum + (x > 0 ? x * Math.log(x) : 0), 0);

export const score = (criterion: Criterion, p: readonly number[]) =>
  criterion === 'least' ? leastConfidence(p) : criterion === 'margin' ? margin(p) : entropy(p);

// The datum the criterion picks: the largest least confidence or entropy, the smallest margin (a near tie goes to the first).
export function pick(criterion: Criterion, data: readonly (readonly number[])[]) {
  if (!data.length) return -1;
  const sign = criterion === 'margin' ? -1 : 1;
  let best = 0;
  for (let i = 1; i < data.length; i++) if (sign * score(criterion, data[i]) > sign * score(criterion, data[best]) + 1e-9) best = i;
  return best;
}

export type Point = readonly [number, number];
export const dist = (u: Point, v: Point) => Math.hypot(u[0] - v[0], u[1] - v[1]);

// max(0, d(a, p) − d(a, n) + α), with a difference within 1e-9 of 0 read as 0 (n exactly on the circle).
export function tripletLoss(a: Point, p: Point, n: Point, alpha: number) {
  const dp = dist(a, p), dn = dist(a, n), raw = dp - dn + alpha;
  return { dp, dn, radius: dp + alpha, loss: raw > 1e-9 ? raw : 0 };
}

// A point kept in the square −1…1 and on the 0.01 grid.
export const clampPoint = ([x, y]: Point): [number, number] => [
  Math.round(Math.min(1, Math.max(-1, x)) * 100) / 100,
  Math.round(Math.min(1, Math.max(-1, y)) * 100) / 100,
];

// How the triplet readout is shown. Near the circle (|d(a, p) − d(a, n) + α| < 0.01) two decimals can say
// "max(0, 0.50 − 0.70 + 0.20) = 0.00" beside "the loss is positive", so the numbers get a third decimal there. A loss
// that is positive but under 0.0005 still shows as 0.000: that is its own state, "almost on the circle".
export function tripletDisplay(dp: number, dn: number, alpha: number, loss: number) {
  const digits = Math.abs(dp - dn + alpha) < 0.01 ? 3 : 2;
  const state = loss === 0 ? (dn - (dp + alpha) > 1e-9 ? 'outside' as const : 'on' as const)
    : loss < 0.0005 ? 'near' as const : 'inside' as const;
  return { digits, state };
}
