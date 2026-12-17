// The numbers behind apps/multimodal's demos (./multimodal.tsx), apart so that the tests can check them
// (../../multimodal-demo.test.mjs): CLIP's zero-shot probabilities and classifier-free guidance.

// p_j = exp(s_j/τ) / Σ_k exp(s_k/τ), the largest s_j/τ taken off first so that τ = 0.01 does not overflow.
export function softmaxT(s: readonly number[], tau: number) {
  if (!s.length) return [];
  const t = Math.max(tau, 1e-9);
  const z = s.map(x => x / t), top = Math.max(...z);
  const e = z.map(x => Math.exp(x - top)), sum = e.reduce((a, b) => a + b, 0);
  return e.map(x => x / sum);
}

// The first index of the largest value.
export const argmax = (v: readonly number[]) => v.reduce((best, x, i) => x > v[best] ? i : best, 0);

export type Vec = readonly [number, number];

// ε̂ = ε(∅) + w (ε(c) − ε(∅)).
export const guide = (uncond: Vec, cond: Vec, w: number): [number, number] =>
  [uncond[0] + w * (cond[0] - uncond[0]), uncond[1] + w * (cond[1] - uncond[1])];
// The same on one coordinate (the x coordinates: 0.2 + 3 × (0.5 − 0.2) = 1.1).
export const guide1 = (uncond: number, cond: number, w: number) => uncond + w * (cond - uncond);

// A square view holding the points (and the origin) with a margin; at least `minSpan` wide, so that two points on top of each
// other do not zoom in without end.
export function fitView(points: readonly Vec[], minSpan = 1) {
  const xs = [0, ...points.map(q => q[0])], ys = [0, ...points.map(q => q[1])];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const span = Math.max(minSpan, x1 - x0, y1 - y0) * 1.2;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { x0: cx - span / 2, x1: cx + span / 2, y0: cy - span / 2, y1: cy + span / 2, span };
}
