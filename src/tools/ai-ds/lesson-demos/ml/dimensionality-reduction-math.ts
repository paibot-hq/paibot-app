// The numbers behind ml/dimensionality-reduction's project-cloud demo (./dimensionality-reduction.tsx), apart so that the tests
// can check them (../../dimensionality-reduction-demo.test.mjs). Sixty points whose sample covariance (divided by N) is exactly
// S = [[7, 2], [2, 4]]: eigenvalues 8 and 3, the first principal component along (2, 1)/√5 (about 26.57°).

export type Sym2 = readonly [number, number, number]; // [[a, b], [b, d]] as [a, b, d]
export const S: Sym2 = [7, 2, 4];
export const N_POINTS = 60;
export const SNAP_DEG = 0.5;

// The eigenvalues l1 ≥ l2 of a symmetric 2×2 matrix and the direction (degrees, in [0, 180)) of l1's eigenvector.
export function eigSym([a, b, d]: Sym2) {
  const m = (a + d) / 2, r = Math.hypot((a - d) / 2, b);
  const angle = ((0.5 * Math.atan2(2 * b, a - d) * 180 / Math.PI) % 180 + 180) % 180;
  return { l1: m + r, l2: m - r, angle };
}

// M^(power) for a symmetric positive definite 2×2 matrix (power ±1/2 here), through its eigenvectors.
export function powSym(M: Sym2, power: number): Sym2 {
  const { l1, l2, angle } = eigSym(M);
  const t = angle * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  const p1 = l1 ** power, p2 = l2 ** power;
  return [p1 * c * c + p2 * s * s, (p1 - p2) * c * s, p1 * s * s + p2 * c * c];
}

const mul = ([a, b, d]: Sym2, [x, y]: readonly [number, number]): [number, number] => [a * x + b * y, b * x + d * y];

// The sample covariance (divided by N) of centred or uncentred points.
export function covariance(points: readonly (readonly [number, number])[]): Sym2 {
  const n = points.length || 1;
  const mx = points.reduce((s, p) => s + p[0], 0) / n, my = points.reduce((s, p) => s + p[1], 0) / n;
  let a = 0, b = 0, d = 0;
  for (const [x, y] of points) { a += (x - mx) ** 2; b += (x - mx) * (y - my); d += (y - my) ** 2; }
  return [a / n, b / n, d / n];
}

// A seeded generator (mulberry32), so that the cloud is the same on the server and in every browser.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The cloud: roughly normal points (a sum of four uniforms), centred, whitened (covariance I), then multiplied by S^(1/2).
export function makeCloud(n = N_POINTS, target: Sym2 = S, seed = 20261216): [number, number][] {
  const rand = mulberry32(seed);
  const raw: [number, number][] = Array.from({ length: n }, () => [rand() + rand() + rand() + rand() - 2, rand() + rand() + rand() + rand() - 2]);
  const mx = raw.reduce((s, p) => s + p[0], 0) / n, my = raw.reduce((s, p) => s + p[1], 0) / n;
  const centred = raw.map(([x, y]) => [x - mx, y - my] as [number, number]);
  const white = powSym(covariance(centred), -0.5), root = powSym(target, 0.5);
  return centred.map(p => mul(root, mul(white, p)));
}

export const CLOUD = makeCloud();

// The variance of the data projected on the line at phi degrees (wᵀSw), and across it (what sticks out).
export function projectedVariance(phiDeg: number, M: Sym2 = S) {
  const t = phiDeg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  const [a, b, d] = M;
  const along = a * c * c + 2 * b * c * s + d * s * s;
  return { along, across: a + d - along, total: a + d };
}

export const mod180 = (x: number) => ((x % 180) + 180) % 180;
const lineDiff = (a: number, b: number) => { const x = mod180(a - b); return Math.min(x, 180 - x); };

// phi moved onto a principal direction when within SNAP_DEG of it; which one it is on (1, 2 or null).
export function snapPhi(phiDeg: number, M: Sym2 = S) {
  const e = eigSym(M), pc1 = e.angle, pc2 = mod180(e.angle + 90);
  if (lineDiff(phiDeg, pc1) <= SNAP_DEG + 1e-9) return { phi: pc1, on: 1 as const };
  if (lineDiff(phiDeg, pc2) <= SNAP_DEG + 1e-9) return { phi: pc2, on: 2 as const };
  return { phi: phiDeg, on: null }; // as given (the slider may stand at 180°)
}
