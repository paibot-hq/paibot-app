// What the graphics demos (./graphics.tsx) work out: a flat shape moved by a list of steps whose order matters, and a small scene of two
// solids turned into pixels, stage by stage.

// ---- transform: each step is a 3x3 matrix [a b c; d e f; 0 0 1] on (x, y, 1). y points up.
export type Point = readonly [number, number];
export type Matrix = readonly [number, number, number, number, number, number];
export type Move = 'right' | 'up' | 'turn' | 'double' | 'half' | 'mirror';
export const MOVES: Readonly<Record<Move, { label: string; rule: string; matrix: Matrix }>> = {
  right: { label: '右へ3', rule: 'x に 3 を足す', matrix: [1, 0, 3, 0, 1, 0] },
  up: { label: '上へ2', rule: 'y に 2 を足す', matrix: [1, 0, 0, 0, 1, 2] },
  turn: { label: '左へ90°回す', rule: '(x,\u00a0y) を (−y,\u00a0x) に', matrix: [0, -1, 0, 1, 0, 0] },
  double: { label: '2倍', rule: 'x も y も 2 倍', matrix: [2, 0, 0, 0, 2, 0] },
  half: { label: '半分', rule: 'x も y も 半分', matrix: [0.5, 0, 0, 0, 0.5, 0] },
  mirror: { label: '左右を反転', rule: 'x の符号を逆に', matrix: [-1, 0, 0, 0, 1, 0] },
};
export const apply = ([a, b, c, d, e, g]: Matrix, [x, y]: Point): Point => [a * x + b * y + c + 0, d * x + e * y + g + 0];
// after(m, n): first n, then m, as one matrix.
export const after = ([a, b, c, d, e, g]: Matrix, [p, q, r, s, t, u]: Matrix): Matrix => [a * p + b * s, a * q + b * t, a * r + b * u + c, d * p + e * s, d * q + e * t, d * r + e * u + g];
export const SAME: Matrix = [1, 0, 0, 0, 1, 0];
export const together = (moves: readonly Move[]) => moves.reduce<Matrix>((sum, move) => after(MOVES[move].matrix, sum), SAME);
// Where a point stands before the first step and after each.
export const journey = (moves: readonly Move[], start: Point) => moves.reduce<Point[]>((path, move) => [...path, apply(MOVES[move].matrix, path[path.length - 1])], [start]);
export const SHAPE: readonly Point[] = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 3], [0, 3]];
export const TIP: Point = [2, 1];
export const same = (a: Matrix, b: Matrix) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);

// ---- render: a box and a taller block behind it, seen from the origin along +z; the picture is square.
export type Solid = readonly [number, number, number];
export interface Face { corners: readonly number[]; paint: Solid }
export interface Scene { points: readonly Solid[]; triangles: readonly Face[]; edges: readonly (readonly [number, number])[] }
const block = ([x, y, z]: Solid, [w, h, d]: Solid): Solid[] => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [x + (i & 1 ? w : -w), y + (i & 2 ? h : -h), z + (i & 4 ? d : -d)] as const);
// The corners of each side, two triangles a side, turning the same way seen from outside.
const SIDES = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
const AWAY = 7, TILT = 0.42;
export function stage(degrees: number): Scene {
  const turn = degrees * Math.PI / 180, [c, s, ct, st] = [Math.cos(turn), Math.sin(turn), Math.cos(TILT), Math.sin(TILT)];
  const solids: [Solid[], Solid][] = [[block([-0.75, -0.55, -0.5], [0.75, 0.75, 0.75]), [226, 128, 58]], [block([0.95, 0.1, 0.65], [0.5, 1.4, 0.5]), [74, 132, 206]]];
  const points = solids.flatMap(([corners]) => corners).map(([x, y, z]): Solid => {
    // Turned about the upright axis, tipped towards the eye, and set down in front of it.
    const [x1, z1] = [c * x + s * z, -s * x + c * z];
    return [x1, ct * y + st * z1, -st * y + ct * z1 + AWAY];
  });
  const triangles = solids.flatMap(([, paint], n) => SIDES.flatMap(([a, b, d, e]) => [[a, b, d], [a, d, e]].map(corners => ({ corners: corners.map(i => i + 8 * n), paint }))));
  return { points, triangles, edges: solids.flatMap((_, n) => EDGES.map(([a, b]) => [a + 8 * n, b + 8 * n] as const)) };
}
// Onto the screen: x and y divided by the distance z, then to 0-1 of the picture, y downwards.
const ZOOM = 1.36;
export const project = ([x, y, z]: Solid): Point => [0.5 + ZOOM * x / z, 0.5 - ZOOM * y / z];
export const LIGHT: Solid = (([x, y, z]) => { const r = Math.hypot(x, y, z); return [x / r, y / r, z / r] as const; })([-0.55, 0.75, -0.6]);

// Fill the triangles on a size x size grid: a pixel belongs to a triangle when its centre does. `depth`: keep the nearest; `light`: darker
// the more a side turns away from the light. Without depth the later triangle covers the earlier, whichever is nearer.
export function rasterize({ points, triangles }: Scene, size: number, { depth, light }: { depth: boolean; light: boolean }) {
  const pixels = new Uint8ClampedArray(size * size * 4), nearest = new Float64Array(size * size).fill(Infinity);
  let filled = 0;
  for (const { corners, paint } of triangles) {
    const solid = corners.map(i => points[i]), flat = solid.map(project).map(([x, y]) => [x * size, y * size] as const), [a, b, c] = flat;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) continue;
    const [u, v] = [1, 2].map(i => solid[i].map((x, k) => x - solid[0][k]));
    let normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    // Towards the eye, whichever way round the corners go.
    if (normal.reduce((sum, x, k) => sum + x * solid[0][k], 0) > 0) normal = normal.map(x => -x);
    const bright = light ? 0.42 + 0.66 * Math.max(0, normal.reduce((sum, x, k) => sum + x * LIGHT[k], 0) / Math.hypot(...normal)) : 1;
    const [left, right] = [Math.min(...flat.map(p => p[0])), Math.max(...flat.map(p => p[0]))], [top, bottom] = [Math.min(...flat.map(p => p[1])), Math.max(...flat.map(p => p[1]))];
    for (let y = Math.max(0, Math.floor(top)); y < Math.min(size, Math.ceil(bottom)); y++) for (let x = Math.max(0, Math.floor(left)); x < Math.min(size, Math.ceil(right)); x++) {
      const [px, py] = [x + 0.5, y + 0.5];
      const wb = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area, wc = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area, wa = 1 - wb - wc;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      // 1/z changes evenly across the screen, z itself does not.
      const z = 1 / (wa / solid[0][2] + wb / solid[1][2] + wc / solid[2][2]), at = y * size + x;
      if (depth && z >= nearest[at]) continue;
      if (pixels[at * 4 + 3] === 0) filled++;
      nearest[at] = z;
      pixels.set([paint[0] * bright, paint[1] * bright, paint[2] * bright, 255], at * 4);
    }
  }
  return { pixels, nearest, filled };
}
