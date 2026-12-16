// shapes/angle-sum's demo (drag-vertex): a triangle with its vertices on a 10 × 6 grid (in squares, y up).

export type P = readonly [number, number];
export const COLS = 10;
export const ROWS = 6;
export const START: readonly P[] = [[0, 0], [8, 0], [3, 5]];
export const MIN_ANGLE = 10; // degrees
export const MIN_SIDE = 1.5; // squares

const deg = (r: number) => (r * 180) / Math.PI;
const mod360 = (x: number) => ((x % 360) + 360) % 360;

// The triangle's corner at vertex i: where its sector starts (degrees, counter-clockwise from +x) and how wide it is.
export function corner(pts: readonly P[], i: number): { start: number; size: number } {
  const [vx, vy] = pts[i], [ax, ay] = pts[(i + 1) % 3], [bx, by] = pts[(i + 2) % 3];
  const da = mod360(deg(Math.atan2(ay - vy, ax - vx))), db = mod360(deg(Math.atan2(by - vy, bx - vx)));
  const ab = mod360(db - da);
  return ab <= 180 ? { start: da, size: ab } : { start: db, size: 360 - ab };
}
export const angles = (pts: readonly P[]) => [0, 1, 2].map(i => corner(pts, i).size);

// Whole degrees that add up to 180: each angle rounded down, then the ones with the largest remainders rounded up
// (the largest-remainder method), so the shown sum is always 180.
export function shownAngles(a: readonly number[]): number[] {
  const total = Math.round(a.reduce((s, x) => s + x, 0));
  const floors = a.map(x => Math.floor(x + 1e-9));
  let left = total - floors.reduce((s, x) => s + x, 0);
  const order = a.map((x, i) => [x - floors[i], i] as const).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
  const out = [...floors];
  for (const [, i] of order) { if (left <= 0) break; out[i]++; left--; }
  return out;
}

// Whether the triangle is allowed: every angle at least 10° and every side at least 1.5 squares.
export function allowed(pts: readonly P[]) {
  for (let i = 0; i < 3; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % 3];
    if (Math.hypot(x2 - x1, y2 - y1) < MIN_SIDE) return false;
  }
  return angles(pts).every(x => x >= MIN_ANGLE - 1e-9);
}

// The grid point nearest (x, y), kept on the grid.
export const snap = (x: number, y: number): P => [Math.min(COLS, Math.max(0, Math.round(x))), Math.min(ROWS, Math.max(0, Math.round(y)))];

// Vertex i moved to q, or the triangle as it was when that is not allowed.
export function moveVertex(pts: readonly P[], i: number, q: P): readonly P[] {
  const next = pts.map((p, j) => (j === i ? q : p));
  return allowed(next) ? next : pts;
}

// Where the three corners go when gathered at one point: A from 180° clockwise, then B, then C ending at 0°, so the three
// together make a straight angle.
export function gatheredStarts(sizes: readonly number[]) {
  return [180 - sizes[0], 180 - sizes[0] - sizes[1], 180 - sizes[0] - sizes[1] - sizes[2]];
}

export const isRight = (x: number) => Math.abs(x - 90) < 1e-6;
