// The numbers behind linalg/distances' mahalanobis-ellipse demo (./distances.tsx), apart so that the tests can check them
// (../../distances-demo.test.mjs). Two variables, mean (0, 0), standard deviations 1, correlation ρ (|ρ| ≤ 0.9).

export const RHO_MAX = 0.9;
export const clampRho = (rho: number) => Math.min(RHO_MAX, Math.max(-RHO_MAX, Number.isFinite(rho) ? rho : 0));

// A seeded uniform generator in [0, 1) (the same cloud on the server and in the browser).
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// n pairs of standard normals (z₁, z₂), drawn once from a fixed seed (Box–Muller).
export function normalPairs(n: number, seed = 20261217): [number, number][] {
  const rnd = mulberry32(seed), out: [number, number][] = [];
  while (out.length < n) {
    const u = 1 - rnd(), v = rnd(), r = Math.sqrt(-2 * Math.log(u));
    out.push([r * Math.cos(2 * Math.PI * v), r * Math.sin(2 * Math.PI * v)]);
  }
  return out;
}

// x = z₁, y = ρz₁ + √(1 − ρ²)z₂: the same pairs move continuously with ρ.
export function correlate([z1, z2]: readonly [number, number], rho: number): [number, number] {
  const r = clampRho(rho);
  return [z1, r * z1 + Math.sqrt(1 - r * r) * z2];
}

export const euclid = (x: number, y: number) => Math.hypot(x, y);

// d_M = √((x² − 2ρxy + y²)/(1 − ρ²)).
export function mahalanobis(x: number, y: number, rho: number) {
  const r = clampRho(rho);
  return Math.sqrt(Math.max(0, (x * x - 2 * r * x * y + y * y) / (1 - r * r)));
}

// The points at Mahalanobis distance c: c·L·(cos t, sin t) with L the Cholesky factor of [[1, ρ], [ρ, 1]].
export function ellipsePoint(c: number, rho: number, t: number): [number, number] {
  return correlate([c * Math.cos(t), c * Math.sin(t)], rho);
}

export const A_POINT = [1.5, 1.5] as const;
export const B_POINT = [1.5, -1.5] as const;
