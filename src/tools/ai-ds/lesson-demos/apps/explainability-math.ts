// The numbers behind apps/explainability's demos (./explainability.tsx), apart so that the tests can check them
// (../../explainability-demo.test.mjs): Grad-CAM on a 3×3 feature map, and Integrated Gradients on F(x) = 1 − ReLU(1 − x).

export type Grid = readonly (readonly number[])[];

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

// The spatial mean of a map: Grad-CAM's channel weight α_k.
export const mean = (g: Grid) => r6(g.flat().reduce((a, b) => a + b, 0) / Math.max(1, g.flat().length));
// Σ_k α_k A^k, cell by cell.
export const weightedSum = (alphas: readonly number[], maps: readonly Grid[]): number[][] =>
  maps[0].map((row, i) => row.map((_, j) => r6(alphas.reduce((sum, alpha, k) => sum + alpha * maps[k][i][j], 0))));
export const relu = (g: Grid): number[][] => g.map(row => row.map(x => (x > 0 ? x : 0)));

// The map at (u, v) in cell units (cell centres at 0, 1, 2), bilinear between the centres, held flat past the outer ones.
export function bilinear(g: Grid, u: number, v: number) {
  const rows = g.length, cols = g[0].length;
  const y = Math.min(rows - 1, Math.max(0, v)), x = Math.min(cols - 1, Math.max(0, u));
  const i0 = Math.min(rows - 2, Math.floor(y)), j0 = Math.min(cols - 2, Math.floor(x));
  const ty = y - i0, tx = x - j0;
  const top = g[i0][j0] * (1 - tx) + g[i0][j0 + 1] * tx, bottom = g[i0 + 1][j0] * (1 - tx) + g[i0 + 1][j0 + 1] * tx;
  return top * (1 - ty) + bottom * ty;
}

// Grad-CAM for one class: the weights, the weighted sum, the map after ReLU, and its largest cell.
export function gradCam(maps: readonly Grid[], grads: readonly Grid[]) {
  const alphas = grads.map(mean);
  const sum = weightedSum(alphas, maps);
  const cam = relu(sum);
  let max = 0, at: [number, number] | null = null;
  cam.forEach((row, i) => row.forEach((x, j) => { if (x > max) { max = x; at = [i, j]; } }));
  return { alphas, sum, cam, max, at: at as [number, number] | null, nothing: max <= 0 };
}

// ---------- Integrated Gradients, x' = 0, x on the 0.1 grid (x10 = 10 x, an integer, so that 1 is exactly 1) ----------

// F(x) = 1 − ReLU(1 − x) = min(x, 1) for x ≥ 0.
export const F = (x: number) => 1 - Math.max(0, 1 - x);
// dF/dx: 1 where 1 − x > 0 (x < 1), 0 from x = 1 on (x = 1 itself counts as 0).
export const gradAt10 = (x10: number) => (x10 < 10 ? 1 : 0);

// The m points (k/m) x, k = 1…m, their gradients, the Riemann sum x (1/m) Σ gradient, the exact F(x) − F(0) = min(x, 1).
export function integratedGradients(x10: number, m: number) {
  const steps = Math.max(1, Math.round(m)), x = x10 / 10;
  const points = Array.from({ length: steps }, (_, i) => {
    const k = i + 1;
    return { k, x: (k * x10) / (10 * steps), grad: k * x10 < 10 * steps ? 1 : 0 };
  });
  const count = points.reduce((sum, q) => sum + q.grad, 0);
  const approx = r6((x * count) / steps), exact = r6(Math.min(x, 1));
  const gradient = gradAt10(x10);
  return { points, approx, exact, diff: r6(approx - exact), bound: r6(x / steps), gradient, gradTimesInput: r6(gradient * x) };
}
