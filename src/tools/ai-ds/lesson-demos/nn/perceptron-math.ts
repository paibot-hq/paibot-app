// The numbers behind nn/perceptron's param-counter demo (./perceptron.tsx), apart so that the tests can check them
// (../../perceptron-demo.test.mjs). A fully connected layer from n units to m has n·m weights and m biases.

export const UNITS_MIN = 1, UNITS_MAX = 1024;
export const clampUnits = (x: number) => Number.isFinite(x) ? Math.max(UNITS_MIN, Math.min(UNITS_MAX, Math.round(x))) : UNITS_MIN;

export interface LayerPair { from: number; to: number; weights: number; biases: number; subtotal: number }

// The pairs of neighbouring layers (sizes from input to output) and the total; without biases each subtotal is n·m.
export function countParams(sizes: readonly number[], bias = true) {
  const pairs: LayerPair[] = [];
  for (let i = 1; i < sizes.length; i++) {
    const n = sizes[i - 1], m = sizes[i];
    const weights = n * m, biases = bias ? m : 0;
    pairs.push({ from: n, to: m, weights, biases, subtotal: weights + biases });
  }
  return { pairs, total: pairs.reduce((s, p) => s + p.subtotal, 0) };
}
