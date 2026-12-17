// The numbers behind eval/overfitting's aic-bic demo (./overfitting.tsx), apart so that the tests can check them
// (../../overfitting-demo.test.mjs). Three nested models whose maximum log-likelihood grows in proportion to the data
// (the same fit per case, a setting made for the explanation): ln L = −c·n.

export const MODELS = [
  { name: 'A', k: 2, c: 1.2 },
  { name: 'B', k: 4, c: 1.14 },
  { name: 'C', k: 8, c: 1.11 },
] as const;
export const N_MIN = 8, N_MAX = 2000;
const TIE = 1e-9;

export interface Row { name: string; k: number; fit: number; aicPen: number; aic: number; bicPen: number; bic: number }

export function rows(n: number): Row[] {
  return MODELS.map(({ name, k, c }) => {
    const fit = 2 * c * n; // −2 ln L
    const aicPen = 2 * k, bicPen = k * Math.log(n);
    return { name, k, fit, aicPen, aic: fit + aicPen, bicPen, bic: fit + bicPen };
  });
}

// The indices of the smallest values (more than one when tied before rounding).
export function argmins(values: readonly number[]) {
  const lo = Math.min(...values);
  return values.flatMap((v, i) => Math.abs(v - lo) <= TIE * Math.max(1, Math.abs(lo)) ? [i] : []);
}

// Decimals to show a column with: 1, or more (3 at most) until values that differ before rounding read differently.
export function digitsFor(values: readonly number[]) {
  for (let d = 1; d < 3; d++) {
    let clash = false;
    for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) {
      if (Math.abs(values[i] - values[j]) > TIE * Math.max(1, Math.abs(values[i])) && values[i].toFixed(d) === values[j].toFixed(d)) clash = true;
    }
    if (!clash) return d;
  }
  return 3;
}

// The slider runs on a log scale: position 0-1000 ↔ n = 8-2000.
export const STEPS = 1000;
export const nFromPos = (pos: number) => Math.max(N_MIN, Math.min(N_MAX, Math.round(N_MIN * (N_MAX / N_MIN) ** (pos / STEPS))));
export const posFromN = (n: number) => Math.round(STEPS * Math.log(n / N_MIN) / Math.log(N_MAX / N_MIN));
