// The numbers behind ml/logistic-regression's softmax-temp demo (./logistic-regression.tsx), apart so that the tests can check
// them (../../logistic-regression-demo.test.mjs). p_i = exp(z_i/T) / Σ_j exp(z_j/T).

export const Z_MIN = -4, Z_MAX = 4, Z_STEP = 0.5;
export const T_MIN = 0.2, T_MAX = 10;

// The softmax of z at temperature T (the largest z/T is taken out first, so that nothing overflows). T is kept in [T_MIN, T_MAX].
export function softmax(z: readonly number[], T: number) {
  if (z.length === 0) return [];
  const t = clampT(T);
  const top = Math.max(...z.map(x => x / t));
  const e = z.map(x => Math.exp(x / t - top));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map(x => x / sum);
}

export function clampT(T: number) {
  if (!Number.isFinite(T)) return 1;
  return Math.min(T_MAX, Math.max(T_MIN, T));
}

// The temperature on a log scale (the slider's value) and back; the ends map exactly to T_MIN and T_MAX.
export const toLog = (T: number) => Math.log10(clampT(T));
export const fromLog = (u: number) => clampT(10 ** u);

// Which classes have the largest logit (more than one: a tie).
export function topClasses(z: readonly number[]) {
  if (z.length === 0) return [];
  const m = Math.max(...z);
  return z.flatMap((x, i) => x === m ? [i] : []);
}

// Whether every logit can take +d and stay on the slider.
export const canShift = (z: readonly number[], d: number) => z.every(x => x + d <= Z_MAX && x + d >= Z_MIN);
export const clampZ = (x: number) => Math.min(Z_MAX, Math.max(Z_MIN, Math.round(x / Z_STEP) * Z_STEP));
