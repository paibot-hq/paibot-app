// The numbers behind linalg/eigen's eigen-circle demo (./eigen.tsx), apart so that the tests can check them
// (../../lesson-demos.test.mjs). A matrix is [a, b, c, d] = [[a, b], [c, d]]; angles are in degrees.

export type Matrix2 = readonly [number, number, number, number];

export const ALIGN_DEG = 1.5; // v within 1.5° of an eigenvector's line counts as on it (green)
export const SNAP_DEG = 4; // a drag, a scrub or the slider snaps to an eigenvector within 4°
export const NEAR_DEG = 10; // within 10°, "almost there"

export interface Eigen2 {
  tr: number; det: number; disc: number;
  kind: 'real' | 'repeated' | 'complex';
  l1?: number; l2?: number; // real eigenvalues, l1 ≥ l2
  re?: number; im?: number; // complex ones, re ± im i
  vecs?: ([number, number] | null)[]; // unit eigenvectors of l1 (and l2)
  all?: boolean; // A = λI: every direction is an eigenvector
}

// The eigenvalues of a 2×2 matrix and, when real, unit eigenvectors.
export function eigen2([a, b, c, d]: Matrix2): Eigen2 {
  const tr = a + d, det = a * d - b * c, disc = tr * tr - 4 * det;
  if (disc < -1e-9) return { tr, det, disc, kind: 'complex', re: tr / 2, im: Math.sqrt(-disc) / 2 };
  const r = Math.sqrt(Math.max(0, disc));
  // A vector A − λI sends to 0: perpendicular to its longer row (null when A − λI = O).
  const nullVec = (l: number): [number, number] | null => {
    const r1 = [a - l, b], r2 = [c, d - l];
    const n1 = Math.hypot(r1[0], r1[1]), n2 = Math.hypot(r2[0], r2[1]);
    const row = n1 >= n2 ? r1 : r2, n = Math.max(n1, n2);
    return n < 1e-9 ? null : [-row[1] / n, row[0] / n];
  };
  if (Math.abs(disc) <= 1e-9) {
    const l = tr / 2, v = nullVec(l);
    return v ? { tr, det, disc, kind: 'repeated', l1: l, l2: l, vecs: [v] } : { tr, det, disc, kind: 'repeated', l1: l, l2: l, all: true };
  }
  const l1 = (tr + r) / 2, l2 = (tr - r) / 2;
  return { tr, det, disc, kind: 'real', l1, l2, vecs: [nullVec(l1), nullVec(l2)] };
}

export interface Svd2 { s1: number; s2: number; u1: [number, number]; u2: [number, number]; round: boolean }

// The singular values σ1 ≥ σ2 ≥ 0 and the ellipse's axes u1, u2; round when σ1 = σ2 (the image is a circle, no axis).
export function svd2([a, b, c, d]: Matrix2): Svd2 {
  const p = a * a + c * c, q = b * b + d * d, r = a * b + c * d; // AᵀA = [p r; r q]
  const m = (p + q) / 2, s = Math.sqrt(((p - q) / 2) ** 2 + r * r);
  const s1 = Math.sqrt(m + s), s2 = Math.sqrt(Math.max(0, m - s));
  const round = s <= 1e-9 * (p + q);
  const t = round ? 0 : 0.5 * Math.atan2(2 * r, p - q);
  const v1: [number, number] = [Math.cos(t), Math.sin(t)], v2: [number, number] = [-v1[1], v1[0]];
  const mul = (v: [number, number]): [number, number] => [a * v[0] + b * v[1], c * v[0] + d * v[1]];
  const u1: [number, number] = s1 > 1e-12 ? mul(v1).map(x => x / s1) as [number, number] : [1, 0];
  const u2: [number, number] = s2 > 1e-9 ? mul(v2).map(x => x / s2) as [number, number] : [-u1[1], u1[0]];
  return { s1, s2, u1, u2, round };
}

export const mod = (x: number, n: number) => ((x % n) + n) % n;
// The direction of a line, in [0, 180).
export function lineAngle(v: readonly [number, number]) { const t = mod(Math.atan2(v[1], v[0]) * 180 / Math.PI, 180); return t >= 180 - 1e-9 ? 0 : t; }
// The angle between two lines (0-90°) and between two directions (0-180°).
export function lineDiff(t1: number, t2: number) { const x = mod(t1 - t2, 180); return Math.min(x, 180 - x); }
export function circDiff(t1: number, t2: number) { const x = mod(t1 - t2, 360); return Math.min(x, 360 - x); }

// How close v at angle th is to an eigenvector's line, and that eigenvalue (shown as the stretch factor).
export function judge(m: Matrix2, th: number) {
  const e = eigen2(m);
  if (e.all) return { e, aligned: true, lam: e.l1!, diff: 0 };
  if (!e.vecs) return { e, aligned: false, lam: null, diff: null };
  let best: { diff: number; idx: number } | null = null;
  e.vecs.forEach((v, i) => { if (!v) return; const diff = lineDiff(th, lineAngle(v)); if (!best || diff < best.diff) best = { diff, idx: i }; });
  const found = best as { diff: number; idx: number } | null;
  if (!found) return { e, aligned: false, lam: null, diff: null };
  return { e, aligned: found.diff <= ALIGN_DEG, lam: found.idx === 0 ? e.l1! : e.l2!, diff: found.diff };
}

// The eigenvectors' directions, both ways (0-360°).
export function eigTargets(m: Matrix2) {
  const e = eigen2(m);
  if (!e.vecs || e.all) return [];
  return e.vecs.flatMap(v => v ? [lineAngle(v), mod(lineAngle(v) + 180, 360)] : []);
}

// th moved onto an eigenvector's direction when within tol degrees of it.
export function snapAngle(m: Matrix2, th: number, tol: number) {
  let best: { t: number; df: number } | null = null;
  for (const t of eigTargets(m)) { const df = circDiff(th, t); if (df <= tol && (!best || df < best.df)) best = { t, df }; }
  return best ? best.t : th;
}
