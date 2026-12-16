// The numbers behind ml/linear-regression's shrink-path demo (./linear-regression.tsx), apart so that the tests can check them
// (../../linear-regression-demo.test.mjs). With orthonormal inputs (XᵀX = I) and the unregularized coefficients z, the
// objectives ½‖y − Xw‖² + (λ/2)‖w‖² (Ridge) and ½‖y − Xw‖² + λ‖w‖₁ (Lasso) are solved coefficient by coefficient:
// Ridge w = z/(1 + λ), Lasso w = sign(z)·max(|z| − λ, 0). λ and z are held as 10 × integers, so that "|z| ≤ λ" and "every
// coefficient is 0" are decided between integers.

export const Z10 = [25, -8, 12] as const; // z = (2.5, −0.8, 1.2)
export const LAMBDA10_MAX = 30; // λ from 0 to 3, by 0.1

export const clampLambda10 = (x: number) => Math.min(LAMBDA10_MAX, Math.max(0, Math.round(Number.isFinite(x) ? x : 0)));

export function ridge(lambda10: number, z10: readonly number[] = Z10) {
  const l = clampLambda10(lambda10);
  return z10.map(z => z / (10 + l));
}

// Whether each Lasso coefficient is exactly 0 (|z| ≤ λ), decided between integers.
export function lassoZero(lambda10: number, z10: readonly number[] = Z10) {
  const l = clampLambda10(lambda10);
  return z10.map(z => Math.abs(z) <= l);
}

export function lasso(lambda10: number, z10: readonly number[] = Z10) {
  const l = clampLambda10(lambda10);
  return z10.map(z => Math.abs(z) <= l ? 0 : Math.sign(z) * (Math.abs(z) - l) / 10);
}

export const lassoAllZero = (lambda10: number, z10: readonly number[] = Z10) => lassoZero(lambda10, z10).every(Boolean);
