// The numbers behind nn/regularization's early-stopping demo (./regularization.tsx), apart so that the tests can check them
// (../../regularization-demo.test.mjs). Epochs 1-100: training loss 0.05 + 0.85e^(−e/10), validation loss
// v(e) = 0.25 + 0.6e^(−e/8) + 0.002e (smallest near epoch 29) plus a fixed sequence of noise.

export const EPOCHS = 100;
export const SMALL = 0.01, LARGE = 0.04; // the noise's half-width

// A fixed sequence in [−1, 1] (mulberry32 from a fixed seed), the same on the server and in the browser.
export const NOISE: readonly number[] = (() => {
  let a = 20261216 >>> 0;
  return Array.from({ length: EPOCHS }, () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  });
})();

export const trainLoss = (e: number) => 0.05 + 0.85 * Math.exp(-e / 10);
export const valSmooth = (e: number) => 0.25 + 0.6 * Math.exp(-e / 8) + 0.002 * e;
// The validation losses of epochs 1..100 (index e − 1).
export const valLosses = (big: boolean) => Array.from({ length: EPOCHS }, (_, i) => valSmooth(i + 1) + NOISE[i] * (big ? LARGE : SMALL));

// Early stopping: an epoch whose validation loss is below the best so far is an improvement (saved, counter back to 0);
// otherwise the counter goes up, and training stops at the epoch it reaches `patience`. stop is null when it never does.
// best is the smallest validation loss up to the stop (never after it).
export function earlyStop(vals: readonly number[], patience: number) {
  let best = 0, counter = 0;
  for (let i = 0; i < vals.length; i++) {
    if (i === 0 || vals[i] < vals[best]) { best = i; counter = 0; } else counter++;
    if (counter >= patience) return { stop: i + 1, best: best + 1 };
  }
  return { stop: null as number | null, best: best + 1 };
}
