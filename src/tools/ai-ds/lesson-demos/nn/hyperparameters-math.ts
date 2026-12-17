// The numbers behind nn/hyperparameters's grid-vs-random demo (./hyperparameters.tsx), apart so that the tests can check
// them (../../hyperparameters-demo.test.mjs). On [0, 1]², x the important hyperparameter, y one that hardly matters:
// f(x, y) = exp(−(x − 0.43)² / (2·0.1²)) + 0.02y.

export type Pt = readonly [number, number];
export const TRIALS = [4, 9, 16, 25] as const;
export const perf = (x: number, y: number) => Math.exp(-((x - 0.43) ** 2) / (2 * 0.1 ** 2)) + 0.02 * y;

// A k × k grid: each axis at (i + 0.5)/k.
export function gridPoints(trials: number): Pt[] {
  const k = Math.max(1, Math.round(Math.sqrt(trials)));
  const pts: Pt[] = [];
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) pts.push([(i + 0.5) / k, (j + 0.5) / k]);
  return pts;
}

// Uniform points on [0, 1]² from a seeded generator (mulberry32).
export function randomPoints(trials: number, seed: number): Pt[] {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: trials }, () => [next(), next()] as Pt);
}

// How many different values of x were tried, and the best point.
export function summary(pts: readonly Pt[]) {
  const xs = new Set(pts.map(p => p[0].toFixed(9)));
  let best = 0;
  pts.forEach((p, i) => { if (perf(p[0], p[1]) > perf(pts[best][0], pts[best][1])) best = i; });
  return { distinctX: xs.size, best: pts.length ? best : -1, bestPerf: pts.length ? perf(pts[best][0], pts[best][1]) : 0 };
}
