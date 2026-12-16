// The numbers behind arch/rnn's unroll demo (./rnn.tsx), apart so that the tests can check them (../../rnn-demo.test.mjs).
// A scalar RNN h_t = tanh(w_x x_t + w_h h_{t−1} + b), h_0 = 0, five inputs.

export interface Weights { wx: number; wh: number; b: number }
export const START: Weights = { wx: 1, wh: 0.5, b: 0 };
export const X_START = [1, 0, 0, 0, 0];
export const X_MIN = -2;
export const X_MAX = 2;
export const X_STEP = 0.5;

// The inside of tanh and h_t for t = 1…n.
export function unroll({ wx, wh, b }: Weights, xs: readonly number[], n = xs.length) {
  const out: { pre: number; h: number; prev: number }[] = [];
  let prev = 0;
  for (let t = 0; t < Math.min(n, xs.length); t++) {
    const pre = wx * xs[t] + wh * prev + b, h = Math.tanh(pre);
    out.push({ pre, h, prev });
    prev = h;
  }
  return out;
}

// x moved by ±0.5, stopping at −2 and 2.
export const bumpX = (x: number, dir: 1 | -1) => Math.min(X_MAX, Math.max(X_MIN, Math.round((x + dir * X_STEP) * 2) / 2));
