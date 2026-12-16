// The numbers behind linalg/gradients' contour-steps demo (./gradients.tsx), apart so that the tests can check them
// (../../gradients-demo.test.mjs). L(w₁, w₂) = (w₁ − 3)² + 2(w₂ + 1)², gradient descent with η = k/20 (k = 1…12).

export type W = readonly [number, number];

export const START: W = [-1, 3];
export const MIN: W = [3, -1];
export const RANGE = { w1: [-2, 8], w2: [-5, 4] } as const;

export const loss = ([a, b]: W) => (a - 3) ** 2 + 2 * (b + 1) ** 2;
export const grad = ([a, b]: W): [number, number] => [2 * (a - 3), 4 * (b + 1)];
export const eta = (k: number) => k / 20; // the slider keeps the integer k; η = 0.05k
export const isZero = (g: W) => Math.hypot(g[0], g[1]) < 1e-12;

// One step w − η∇L.
export function step(w: W, k: number): [number, number] {
  const g = grad(w), e = eta(k);
  return [w[0] - e * g[0], w[1] - e * g[1]];
}

// Beyond three times the drawn range (about its centre): the run has diverged.
export function diverged([a, b]: W) {
  const c1 = (RANGE.w1[0] + RANGE.w1[1]) / 2, h1 = (RANGE.w1[1] - RANGE.w1[0]) / 2;
  const c2 = (RANGE.w2[0] + RANGE.w2[1]) / 2, h2 = (RANGE.w2[1] - RANGE.w2[0]) / 2;
  return !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - c1) > 3 * h1 || Math.abs(b - c2) > 3 * h2;
}

// Up to n steps from the end of `path` (t steps so far); stops on the step that diverges.
export function run(path: readonly W[], t: number, k: number, n: number) {
  const out = path.slice() as W[];
  let w = out[out.length - 1], steps = t;
  for (let i = 0; i < n; i++) {
    w = step(w, k);
    steps += 1;
    out.push(w);
    if (diverged(w)) return { path: out, t: steps, diverged: true };
  }
  return { path: out, t: steps, diverged: false };
}

// The segment from p toward q, cut where it leaves the box [x0, x1] × [y0, y1] (p inside).
export function clipSegment(p: W, q: W, x0: number, x1: number, y0: number, y1: number): [number, number] {
  let s = 1;
  const dx = q[0] - p[0], dy = q[1] - p[1];
  if (dx > 0 && q[0] > x1) s = Math.min(s, (x1 - p[0]) / dx);
  if (dx < 0 && q[0] < x0) s = Math.min(s, (x0 - p[0]) / dx);
  if (dy > 0 && q[1] > y1) s = Math.min(s, (y1 - p[1]) / dy);
  if (dy < 0 && q[1] < y0) s = Math.min(s, (y0 - p[1]) / dy);
  s = Math.max(0, s);
  return [p[0] + s * dx, p[1] + s * dy];
}
