// shapes/quadrilaterals' demo (family): parallelogram ABCD with AB along the bottom (A at the left), sides AB and AD and
// angle A set by sliders; or, in trapezoid mode, DC = t placed to the right of D, so only AB and DC are parallel.
// Lengths in cm, angles in degrees; points in cm with y up and A at the origin.

export type Pt = readonly [number, number];
export type Shape = { ab: number; ad: number; angle: number; trap: boolean; t: number };
export type Name = 'square' | 'rectangle' | 'rhombus' | 'parallelogram' | 'trapezoid';

export const LEN_MIN = 2, LEN_MAX = 8, LEN_STEP = 0.5;
export const ANGLE_MIN = 30, ANGLE_MAX = 150, ANGLE_STEP = 5;
export const T_MIN = 1;
export const START: Shape = { ab: 6, ad: 4, angle: 70, trap: false, t: 6 };
export const PRESETS = [
  { key: 'start', ab: 6, ad: 4, angle: 70 },
  { key: 'rhombus', ab: 5, ad: 5, angle: 50 },
  { key: 'rectangle', ab: 7, ad: 4, angle: 90 },
  { key: 'square', ab: 5, ad: 5, angle: 90 },
] as const;
export const LEN_TOL = 0.01, ANGLE_TOL = 0.5;

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const near = (a: number, b: number) => Math.abs(a - b) <= LEN_TOL;
const dist = (p: Pt, q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1]);

// The top side DC: AB itself outside trapezoid mode, t in it (t = AB is the parallelogram again).
export const topSide = (s: Shape) => (s.trap ? Math.min(s.t, s.ab) : s.ab);
export function corners(s: Shape): { A: Pt; B: Pt; C: Pt; D: Pt } {
  const D: Pt = [s.ad * Math.cos(rad(s.angle)), s.ad * Math.sin(rad(s.angle))];
  return { A: [0, 0], B: [s.ab, 0], C: [D[0] + topSide(s), D[1]], D };
}
export const isParallelogram = (s: Shape) => !s.trap || near(topSide(s), s.ab);
export function name(s: Shape): Name {
  if (!isParallelogram(s)) return 'trapezoid';
  const equal = near(s.ab, s.ad), right = Math.abs(s.angle - 90) <= ANGLE_TOL;
  return equal && right ? 'square' : right ? 'rectangle' : equal ? 'rhombus' : 'parallelogram';
}
// The three condition lines: pairs of parallel opposite sides, all 4 sides equal, all 4 angles right.
export function conditions(s: Shape) {
  const n = name(s);
  return { pairs: n === 'trapezoid' ? 1 : 2, equalSides: n === 'square' || n === 'rhombus', rightAngles: n === 'square' || n === 'rectangle' };
}
// The names it also belongs to.
export function family(n: Name): Name[] {
  return n === 'square' ? ['rectangle', 'rhombus', 'parallelogram'] : n === 'rectangle' || n === 'rhombus' ? ['parallelogram'] : [];
}
// The diagonals AC and BD, where they cross, and the three checks.
export function diagonals(s: Shape) {
  const { A, B, C, D } = corners(s);
  const r = [C[0] - A[0], C[1] - A[1]], q = [D[0] - B[0], D[1] - B[1]];
  const cross = r[0] * q[1] - r[1] * q[0];
  const u = ((B[0] - A[0]) * q[1] - (B[1] - A[1]) * q[0]) / cross; // O = A + u·AC
  const v = ((B[0] - A[0]) * r[1] - (B[1] - A[1]) * r[0]) / cross; // O = B + v·BD
  const O: Pt = [A[0] + u * r[0], A[1] + u * r[1]];
  const ac = dist(A, C), bd = dist(B, D);
  const between = deg(Math.acos(Math.min(1, Math.abs(r[0] * q[0] + r[1] * q[1]) / (ac * bd))));
  return {
    O, ac, bd, u, v,
    bisect: Math.abs(u - 0.5) * ac <= LEN_TOL && Math.abs(v - 0.5) * bd <= LEN_TOL,
    equal: near(ac, bd),
    perpendicular: Math.abs(between - 90) <= ANGLE_TOL,
  };
}
// Left and right ends (cm, from A) and the height: the figure's box.
export function bounds(s: Shape) {
  const { B, C, D } = corners(s);
  return { left: Math.min(0, D[0]), right: Math.max(B[0], C[0]), height: D[1] };
}
// t after AB changes: never longer than AB.
export const clampT = (t: number, ab: number) => Math.max(T_MIN, Math.min(t, ab));
export const numText = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
