// The numbers behind stats/time-series's demos (./time-series.tsx), apart so that the tests can check them
// (../../time-series-demo.test.mjs): three years of quarterly sales, their moving averages, and AR(1) paths and forecasts.

// A seeded generator of uniform numbers in [0, 1) (mulberry32), and standard normal numbers from it (Box–Muller).
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function normals(seed: number, count: number) {
  const rng = mulberry32(seed), out: number[] = [];
  for (let i = 0; i < count; i++) {
    const u = 1 - rng(), v = rng();
    out.push(Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v));
  }
  return out;
}

// ---- decompose: periods t = 1..12 (quarters 1-4 of three years) ----
export const PERIODS = 12;
export const trend = (t: number) => 100 + 3 * t;
export const SEASON_ADD = [-10, -5, -5, 20] as const; // sums to 0 over a year
export const SEASON_MUL = [0.9, 0.95, 0.95, 1.2] as const; // averages 1 over a year
export const NOISE_SD = 3;
export const NOISE = normals(124, PERIODS).map(x => NOISE_SD * x); // fixed, the same on the server and in the browser

// The sales of periods 1..12 (index 0..11): trend + season (or trend × season) + irregular noise (when `noise`).
export function sales({ noise, multiplicative = false }: { noise: boolean; multiplicative?: boolean }) {
  const out: number[] = [];
  for (let t = 1; t <= PERIODS; t++) {
    const q = (t - 1) % 4;
    const base = multiplicative ? trend(t) * SEASON_MUL[q] : trend(t) + SEASON_ADD[q];
    out.push(base + (noise ? NOISE[t - 1] : 0));
  }
  return out;
}

// The backward moving average of k periods: the mean of x[i − k + 1..i]; null for the first k − 1 periods.
export function backwardMA(x: readonly number[], k: number) {
  return x.map((_, i) => {
    if (i < k - 1) return null;
    let s = 0;
    for (let j = i - k + 1; j <= i; j++) s += x[j];
    return s / k;
  });
}
// The backward average's lag behind a straight trend: (k − 1)/2 periods.
export const lag = (k: number) => (k - 1) / 2;

// The centred moving average 2×4: weights 1/8, 1/4, 1/4, 1/4, 1/8 on x[i − 2..i + 2]; null for the first and last two.
export const CENTERED_W = [1 / 8, 1 / 4, 1 / 4, 1 / 4, 1 / 8] as const;
export function centeredMA(x: readonly number[]) {
  return x.map((_, i) => {
    if (i < 2 || i > x.length - 3) return null;
    let s = 0;
    for (let j = 0; j < 5; j++) s += CENTERED_W[j] * x[i - 2 + j];
    return s;
  });
}

// The largest gap |average − trend| over the periods where the average exists.
export function maxGap(avg: readonly (number | null)[]) {
  let m = 0;
  avg.forEach((v, i) => { if (v !== null) m = Math.max(m, Math.abs(v - trend(i + 1))); });
  return m;
}

// The smallest and largest gap average − trend over the periods where the average exists (null when there are none).
export function gapRange(avg: readonly (number | null)[]) {
  let lo = Infinity, hi = -Infinity;
  avg.forEach((v, i) => { if (v !== null) { const d = v - trend(i + 1); lo = Math.min(lo, d); hi = Math.max(hi, d); } });
  return lo <= hi ? { lo, hi } : null;
}

// ---- ar1: x_t = c + φ x_{t−1} + ε_t ----
export const PAST = 40; // periods T − 39..T drawn left of the forecasts
export const AHEAD = 10;
export const AR_NOISE = normals(22, PAST); // ε, standard deviation 1, fixed
// |φ| < 1 (to 1e-9): then the series has a level μ = c / (1 − φ) it returns to.
export const stationary = (phi: number) => Math.abs(phi) < 1 - 1e-9;
export const level = (phi: number, c: number) => stationary(phi) ? c / (1 - phi) : null;

// The forecasts x̂_{T+1..T+h}: x̂_{T+1} = c + φ x_T, then each from the one before.
export function forecast(phi: number, c: number, xT: number, h = AHEAD) {
  const out: number[] = [];
  let x = xT;
  for (let i = 0; i < h; i++) { x = c + phi * x; out.push(x); }
  return out;
}

// A simulated past, periods T − 39..T (40 values, x_T last), for |φ| < 1 only. With errors it is built backwards from the
// observed x_T, x_{t−1} = c + φ x_t + ε (a stationary Gaussian AR(1) run backwards in time is the same AR(1)), so the series
// ends at x_T naturally. Without errors it is the path x_{T−j} = μ + (x_T − μ)/φ^j that reaches x_T on its way to μ; it is
// kept only back to its first value beyond ±AR_KEEP (so that its line runs off the figure's edge), earlier periods null.
export const AR_KEEP = 15;
export function simulatePast(phi: number, c: number, xT: number, noise: boolean): (number | null)[] | null {
  const mu = level(phi, c);
  if (mu === null) return null;
  const out: (number | null)[] = Array(PAST).fill(null);
  out[PAST - 1] = xT;
  if (noise) {
    for (let j = 1; j < PAST; j++) out[PAST - 1 - j] = c + phi * (out[PAST - j] as number) + AR_NOISE[j];
    return out;
  }
  const d = xT - mu;
  if (Math.abs(d) < 1e-12) return out.fill(mu);
  if (Math.abs(phi) < 1e-12) return out; // φ = 0: every x_t is c, so nothing before an x_T ≠ c fits the model
  for (let j = 1; j < PAST; j++) {
    const v = mu + d / phi ** j;
    out[PAST - 1 - j] = v;
    if (Math.abs(v) > AR_KEEP) break;
  }
  return out;
}
