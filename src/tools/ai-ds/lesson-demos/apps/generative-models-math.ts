// The numbers behind apps/generative-models' demos (./generative-models.tsx), apart so that the tests can check them
// (../../generative-models-demo.test.mjs).

// reparam: z = μ + σε, with ε drawn from N(0, 1) and cut to −2.5..2.5 (so that z stays within −8..8).
export const EPS_LIMIT = 2.5;
export const clipEps = (e: number) => (Number.isFinite(e) ? Math.max(-EPS_LIMIT, Math.min(EPS_LIMIT, e)) : 0);
export const reparamZ = (mu: number, sigma: number, eps: number) => mu + sigma * clipEps(eps);
// ∂z/∂μ = 1, ∂z/∂σ = ε.
export const reparamGrad = (eps: number) => ({ dMu: 1, dSigma: clipEps(eps) });

export const normalPdf = (x: number, mu = 0, sigma = 1) => Math.exp(-0.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));

// A standard normal number from two uniforms in [0, 1) (Box–Muller); u1 = 0 is moved off 0 so that ln stays finite.
export const boxMuller = (u1: number, u2: number) => Math.sqrt(-2 * Math.log(Math.max(u1, 1e-12))) * Math.cos(2 * Math.PI * u2);

// A small seeded generator of uniforms in [0, 1) (mulberry32), so that the server and the browser draw the same noise.
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// n standard normal numbers from a seed.
export function normals(seed: number, n: number) {
  const next = mulberry32(seed), out: number[] = [];
  for (let i = 0; i < n; i++) out.push(boxMuller(next(), next()));
  return out;
}

// diffusion-noise: DDPM's linear schedule, β_1 = 0.0001 … β_1000 = 0.02, ᾱ_t = Π_{s≤t} (1 − β_s), ᾱ_0 = 1.
export const T_STEPS = 1000;
export const BETA_1 = 0.0001, BETA_T = 0.02;
export const beta = (s: number) => BETA_1 + (BETA_T - BETA_1) * (s - 1) / (T_STEPS - 1);

// ᾱ_0 … ᾱ_1000.
export const ALPHA_BAR: readonly number[] = (() => {
  const out = [1];
  for (let s = 1; s <= T_STEPS; s++) out.push(out[s - 1] * (1 - beta(s)));
  return out;
})();

export function diffusionCoefs(t: number) {
  const step = Math.max(0, Math.min(T_STEPS, Math.round(t)));
  const ab = ALPHA_BAR[step];
  return { alphaBar: ab, signal: Math.sqrt(ab), noise: Math.sqrt(1 - ab) };
}

// The 8×8 heart, row by row: +1 on the heart, −1 on the background.
const HEART_ROWS = [
  '.##..##.',
  '########',
  '########',
  '########',
  '.######.',
  '..####..',
  '...##...',
  '........',
];
export const HEART: readonly number[] = HEART_ROWS.flatMap(row => [...row].map(ch => (ch === '#' ? 1 : -1)));

// x_t = √ᾱ_t x_0 + √(1 − ᾱ_t) ε, pixel by pixel.
export function noisy(x0: readonly number[], eps: readonly number[], t: number) {
  const { signal, noise } = diffusionCoefs(t);
  return x0.map((x, i) => signal * x + noise * (eps[i] ?? 0));
}

// A pixel's grey, 0 (black) for −1 or less … 255 (white) for +1 or more.
export const grey = (x: number) => Math.round((Math.max(-1, Math.min(1, Number.isFinite(x) ? x : 0)) + 1) / 2 * 255);
