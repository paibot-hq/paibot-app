// triangle-trig/sine-law's demo math: B at the origin, C(√6, 0) (a = √6), the ray from B at B = 45°, and the circle of
// radius b about C. A point of the ray at distance t from B is on the circle when t² − 2√3 t + 6 − b² = 0, so
// t = √3 ± √(b² − 3).

export type Pt = [number, number];
export const SQ3 = Math.sqrt(3), SQ6 = Math.sqrt(6);
export const C: Pt = [SQ6, 0];
export const B_DEG = 45;
const EPS = 1e-9;
const U: Pt = [Math.SQRT1_2, Math.SQRT1_2];
const deg = (r: number) => (r * 180) / Math.PI;

// The angle at A of the triangle ABC, and C = 180° − 45° − A.
function triangleAt(t: number) {
  const A: Pt = [t * U[0], t * U[1]];
  const ab: Pt = [-A[0], -A[1]], ac: Pt = [C[0] - A[0], C[1] - A[1]];
  const angleA = deg(Math.acos((ab[0] * ac[0] + ab[1] * ac[1]) / Math.hypot(...ab) / Math.hypot(...ac)));
  return { A, t, angleA, angleC: 180 - B_DEG - angleA };
}

export type Solution =
  | { kind: 'none' }
  | { kind: 'tangent' | 'one' | 'atB' | 'two'; triangles: ReturnType<typeof triangleAt>[] };

export function solve(b: number): Solution {
  const d = b * b - 3;
  if (d < -EPS) return { kind: 'none' };
  if (Math.abs(d) <= EPS) return { kind: 'tangent', triangles: [triangleAt(SQ3)] };
  const s = Math.sqrt(d), near = SQ3 - s, far = SQ3 + s;
  // b = √6: the nearer point is B itself, so only one triangle; b > √6: the nearer point is behind B, off the ray.
  if (Math.abs(near) <= EPS) return { kind: 'atB', triangles: [triangleAt(far)] };
  if (near < 0) return { kind: 'one', triangles: [triangleAt(far)] };
  return { kind: 'two', triangles: [triangleAt(near), triangleAt(far)] };
}

// sin A = a sin B / b = √3 / b.
export const sinA = (b: number) => SQ3 / b;

// The second candidate when there is one triangle (b > √6): sin A = √3 / b also holds for 180° − A, but with B = 45° that
// angle passes 180°, so it is rejected. Worked from A as shown (one decimal), so that A and 180° − A add to 180.0.
export function rejected(angleA: number) {
  const other = Math.round((180 - Number(angleA.toFixed(1))) * 10) / 10;
  return { other, sum: Math.round((other + B_DEG) * 10) / 10 };
}
