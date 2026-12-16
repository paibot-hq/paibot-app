// The numbers behind arch/lstm-gru's clip demo (./lstm-gru.tsx), apart so that the tests can check them
// (../../lstm-gru-demo.test.mjs). Gradient clipping of a 2-D gradient g by the norm or element by element.

export type V2 = readonly [number, number];

export const norm = (g: V2) => Math.hypot(g[0], g[1]);

// By the norm: unchanged when ‖g‖ ≤ θ (g = 0 included, no division), else scaled by θ/‖g‖.
export function clipByNorm(g: V2, theta: number) {
  const n = norm(g);
  if (n <= theta) return { g: [g[0], g[1]] as [number, number], scale: 1, clipped: false };
  const scale = theta / n;
  return { g: [g[0] * scale, g[1] * scale] as [number, number], scale, clipped: true };
}

// Element by element: each component cut to [−θ, θ].
export function clipByValue(g: V2, theta: number) {
  const c = (x: number) => Math.min(theta, Math.max(-theta, x));
  const out: [number, number] = [c(g[0]), c(g[1])];
  return { g: out, clipped: out[0] !== g[0] || out[1] !== g[1] };
}

// The direction in degrees (−180, 180]; null for the zero vector.
export const angle = (g: V2) => (g[0] === 0 && g[1] === 0 ? null : Math.atan2(g[1], g[0]) * 180 / Math.PI);
export function angleBetween(a: V2, b: V2) {
  const x = angle(a), y = angle(b);
  if (x === null || y === null) return 0;
  const d = Math.abs(x - y) % 360;
  return Math.min(d, 360 - d);
}
