// triangle-properties/centers's demo math: the circumcenter, incenter, centroid and orthocenter of a triangle, and what
// the figure needs around them (feet, angles, the big triangle through A, B, C parallel to the opposite sides).

export type Pt = [number, number];

const sub = (p: Pt, q: Pt): Pt => [p[0] - q[0], p[1] - q[1]];
const dot = (p: Pt, q: Pt) => p[0] * q[0] + p[1] * q[1];
export const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);

// Twice the signed area; the triangle's area is half its absolute value.
export const cross2 = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export const area = (a: Pt, b: Pt, c: Pt) => Math.abs(cross2(a, b, c)) / 2;
export const MIN_AREA = 0.5;

export const centroid = (a: Pt, b: Pt, c: Pt): Pt => [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];

export function circumcenter(a: Pt, b: Pt, c: Pt): Pt {
  const d = 2 * cross2(a, b, c);
  const a2 = dot(a, a), b2 = dot(b, b), c2 = dot(c, c);
  return [
    (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d,
    (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d,
  ];
}

// H = A + B + C − 2O (the Euler line: O, G, H in a row with GH = 2OG).
export function orthocenter(a: Pt, b: Pt, c: Pt): Pt {
  const o = circumcenter(a, b, c);
  return [a[0] + b[0] + c[0] - 2 * o[0], a[1] + b[1] + c[1] - 2 * o[1]];
}

export function incenter(a: Pt, b: Pt, c: Pt): { I: Pt; r: number } {
  const la = dist(b, c), lb = dist(c, a), lc = dist(a, b), s = la + lb + lc;
  return {
    I: [(la * a[0] + lb * b[0] + lc * c[0]) / s, (la * a[1] + lb * b[1] + lc * c[1]) / s],
    r: (2 * area(a, b, c)) / s,
  };
}

// The foot of the perpendicular from p to the line qr, and where it lies along qr (0 at q, 1 at r).
export function foot(p: Pt, q: Pt, r: Pt): { F: Pt; t: number } {
  const d = sub(r, q), t = dot(sub(p, q), d) / dot(d, d);
  return { F: [q[0] + t * d[0], q[1] + t * d[1]], t };
}

// Where the bisector of the angle at p meets the side qr (it divides qr in the ratio pq : pr).
export function bisectorFoot(p: Pt, q: Pt, r: Pt): Pt {
  const u = dist(p, q), v = dist(p, r), t = u / (u + v);
  return [q[0] + t * (r[0] - q[0]), q[1] + t * (r[1] - q[1])];
}

// The angle at p, in degrees.
export function angleAt(p: Pt, q: Pt, r: Pt) {
  const u = sub(q, p), v = sub(r, p);
  return (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / Math.hypot(...u) / Math.hypot(...v)))) * 180) / Math.PI;
}

export function kind(a: Pt, b: Pt, c: Pt): { kind: 'acute' | 'right' | 'obtuse'; max: number; at: 0 | 1 | 2 } {
  const angles = [angleAt(a, b, c), angleAt(b, c, a), angleAt(c, a, b)];
  const at = angles.indexOf(Math.max(...angles)) as 0 | 1 | 2, max = angles[at];
  return { kind: Math.abs(max - 90) < 0.05 ? 'right' : max > 90 ? 'obtuse' : 'acute', max, at };
}

// Inside (or on) the triangle.
export function inside(p: Pt, a: Pt, b: Pt, c: Pt) {
  const s = Math.sign(cross2(a, b, c)), e = 1e-9;
  return s * cross2(a, b, p) >= -e && s * cross2(b, c, p) >= -e && s * cross2(c, a, p) >= -e;
}

// The big triangle whose sides pass through A, B, C parallel to the opposite sides: A, B, C are the midpoints of its
// sides, and its circumcenter is H.
export const bigTriangle = (a: Pt, b: Pt, c: Pt): Pt[] => [
  [b[0] + c[0] - a[0], b[1] + c[1] - a[1]],
  [c[0] + a[0] - b[0], c[1] + a[1] - b[1]],
  [a[0] + b[0] - c[0], a[1] + b[1] - c[1]],
];

export const PRESETS: Record<'acute' | 'right' | 'obtuse' | 'equilateral', Pt[]> = {
  acute: [[-1, 4], [-4, -2], [4, -2]],
  right: [[-3, 3], [-3, -2], [3, -2]],
  obtuse: [[-1, 0], [-4, -2], [4, -2]],
  equilateral: [[0, 4], [-3.5, -2], [3.5, -2]],
};
