// The numbers behind coordinate-geometry/circle's line-slide demo (./circle.tsx), apart so that the tests can check them:
// the circle x² + y² = r² and the line y = x + k. The distance from the centre is d = |k|/√2; when d < r the line cuts the
// chord 2√(r² − d²) between x = (−k ± √(2r² − k²)) / 2.

export const TANGENT_K = 5 * Math.SQRT2;

export function slide(k: number, r = 5) {
  const d = Math.abs(k) / Math.SQRT2;
  const disc = 2 * r * r - k * k;
  if (disc < -1e-9) return { d, kind: 'none' as const, points: [] as [number, number][] };
  if (Math.abs(disc) <= 1e-9) return { d, kind: 'tangent' as const, points: [[-k / 2, k / 2]] as [number, number][] };
  const s = Math.sqrt(disc), x1 = (-k + s) / 2, x2 = (-k - s) / 2;
  return { d, kind: 'two' as const, points: [[x1, x1 + k], [x2, x2 + k]] as [number, number][], chord: 2 * Math.sqrt(r * r - d * d) };
}

// The foot of the perpendicular from the origin to y = x + k.
export const foot = (k: number): [number, number] => [-k / 2, k / 2];
