// The numbers behind geometric-reasoning/construction's demos (./construction.tsx), apart so that the tests can check them.

export type Pt = [number, number];

// Where the circles (c1, r1) and (c2, r2) meet: none, one point (touching) or two (left of c1→c2 first).
export function circleMeet(c1: Pt, r1: number, c2: Pt, r2: number, eps = 1e-9): Pt[] {
  const dx = c2[0] - c1[0], dy = c2[1] - c1[1], d = Math.hypot(dx, dy);
  if (d < eps || d > r1 + r2 + eps || d < Math.abs(r1 - r2) - eps) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h2 = r1 * r1 - a * a;
  const mx = c1[0] + a * dx / d, my = c1[1] + a * dy / d;
  if (h2 <= eps) return [[mx, my]];
  const h = Math.sqrt(h2);
  return [[mx - h * dy / d, my + h * dx / d], [mx + h * dy / d, my - h * dx / d]];
}

// radius: A(−3, 0), B(3, 0) (AB = 6) and circles of radius r about both: 2, 1 or 0 points, on the line x = 0.
export const SEGMENT: [Pt, Pt] = [[-3, 0], [3, 0]];
export const bisectorPoints = (r: number) => circleMeet(SEGMENT[0], r, SEGMENT[1], r);

// steps: the three constructions, as the lesson's figure draws them.
const rad = (deg: number) => deg * Math.PI / 180;
export const ANGLE = (() => {
  const O: Pt = [-3, -2], A: Pt = [0, -2], B: Pt = [O[0] + 3 * Math.cos(rad(60)), O[1] + 3 * Math.sin(rad(60))];
  // The point inside the angle (away from O) where the circles of radius 2.5 about A and B meet.
  const P = circleMeet(A, 2.5, B, 2.5).sort((p, q) => Math.hypot(q[0] - O[0], q[1] - O[1]) - Math.hypot(p[0] - O[0], p[1] - O[1]))[0];
  return { O, A, B, P, radius: 3, arc: 2.5 };
})();
export const BISECTOR = { A: [-1.5, 0] as Pt, B: [1.5, 0] as Pt, radius: 2.5, P: [0, 2] as Pt, Q: [0, -2] as Pt, M: [0, 0] as Pt };
export const PERPENDICULAR = { line: -1, P: [0, 2] as Pt, A: [-2, -1] as Pt, B: [2, -1] as Pt, radius: Math.sqrt(13), arc: 2.5, Q: [0, -2.5] as Pt, H: [0, -1] as Pt };

// The direction (degrees) from p to q.
export const heading = (p: Pt, q: Pt) => Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
