// The numbers behind stats/estimation's demos (./estimation.tsx), apart so that the tests can check them
// (../../estimation-demo.test.mjs): the likelihood of k heads in n tosses, and the Beta prior and posterior.
// Everything is computed in logs, with 0·log 0 = 0 (so p^0 = 1 at p = 0).

export const xlogy = (x: number, y: number) => x === 0 ? 0 : x * Math.log(y);

// log L(p) = k log p + (n − k) log(1 − p): the likelihood of one sequence with k heads (−∞ where it is 0).
export const logLik = (p: number, n: number, k: number) => xlogy(k, p) + xlogy(n - k, 1 - p);
export const mle = (n: number, k: number) => k / n;
// L(p) / L(k/n): the relative likelihood, 1 at the maximum.
export const relLik = (p: number, n: number, k: number) => Math.exp(logLik(p, n, k) - logLik(mle(n, k), n, k));

// log C(n, k).
export function logChoose(n: number, k: number) {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}

// C(n, k) exactly, as a whole number (each step r·(n − k + i)/i is a whole number again).
export function choose(n: number, k: number) {
  let r = 1n;
  for (let i = 1; i <= k; i++) r = r * BigInt(n - k + i) / BigInt(i);
  return r;
}

// A likelihood for reading against the axis: to three decimals from 0.001 up ("0.267"), in powers of ten below that.
export const LIK_PLAIN = 0.001;
export const plainLik = (x: number) => x >= LIK_PLAIN;

// x as "1.2×10^−9": the mantissa (to one decimal) and the exponent; exponent 0 for 0.
export function sci(x: number) {
  if (!(x > 0)) return { mant: '0', exp: 0 };
  let exp = Math.floor(Math.log10(x));
  let mant = x / 10 ** exp;
  if (Number(mant.toFixed(1)) >= 10) { exp += 1; mant /= 10; }
  return { mant: mant.toFixed(1), exp };
}
export const sciText = (x: number) => { const { mant, exp } = sci(x); return exp === 0 ? mant : `${mant}×10^${String(exp).replace('-', '−')}`; };

// Beta(a, b), a, b ≥ 1: its log density up to a constant, its mode (null when a = b = 1: flat), and relative to the mode.
export const logBetaKernel = (p: number, a: number, b: number) => xlogy(a - 1, p) + xlogy(b - 1, 1 - p);
export const betaMode = (a: number, b: number) => a + b - 2 <= 1e-12 ? null : (a - 1) / (a + b - 2);
export function relBeta(p: number, a: number, b: number) {
  const m = betaMode(a, b);
  return m === null ? 1 : Math.exp(logBetaKernel(p, a, b) - logBetaKernel(m, a, b));
}

// The three estimates with a Beta(a, b) prior and k heads in n tosses: the posterior is Beta(k + a, n − k + b).
// With a, b ≥ 1 and n ≥ 1, the MAP's denominator n + a + b − 2 is at least 1.
export function estimates(n: number, k: number, a: number, b: number) {
  const map = (k + a - 1) / (n + a + b - 2);
  return { mle: k / n, map, mean: (k + a) / (n + a + b), edge: map <= 1e-12 || map >= 1 - 1e-12 };
}

// k kept within 0..n when n moves.
export const fitK = (n: number, k: number) => Math.max(0, Math.min(n, k));
