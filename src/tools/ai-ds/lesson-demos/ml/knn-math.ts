// The numbers behind ml/knn's lsh-curve demo (./knn.tsx), apart so that the tests can check them (../../knn-demo.test.mjs).
// Random-hyperplane LSH: one bit agrees with probability p = 1 − θ/180°, a table's b-bit key with p^b, and a pair becomes a
// candidate (its keys agree in at least one of L tables) with 1 − (1 − p^b)^L.

export const THETA_MAX = 180;
export const B_MIN = 1, B_MAX = 10, L_MIN = 1, L_MAX = 10;

const clampInt = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(x) ? x : lo)));

export function lsh(thetaDeg: number, bits: number, tables: number) {
  const theta = Math.min(THETA_MAX, Math.max(0, Number.isFinite(thetaDeg) ? thetaDeg : 0));
  const b = clampInt(bits, B_MIN, B_MAX), L = clampInt(tables, L_MIN, L_MAX);
  const p = 1 - theta / THETA_MAX;
  const key = p ** b;
  const candidate = 1 - (1 - key) ** L;
  return { p, key, candidate };
}

export const candidateProbability = (thetaDeg: number, bits: number, tables: number) => lsh(thetaDeg, bits, tables).candidate;
