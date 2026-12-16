// symmetry/symmetry's demo (fold-turn): a line-symmetric hexagon ABCDEF (axis x = 0) and a point-symmetric hexagon PQRSTU
// (centre O). Points in grid squares, y up.

export type Pt = readonly [number, number];
export type Mode = 'line' | 'point';

export const LINE_NAMES = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export const LINE_SHAPE: Pt[] = [[0, 7], [3, 5], [2, 1], [0, 0], [-2, 1], [-3, 5]];
export const POINT_NAMES = ['P', 'Q', 'R', 'S', 'T', 'U'] as const;
export const POINT_SHAPE: Pt[] = [[4, 1], [2, 4], [-2, 3], [-4, -1], [-2, -4], [2, -3]];

// The vertex that vertex i lands on: its mirror image across the axis, or its half-turn image about O.
export const lineMate = (i: number) => (6 - i) % 6; // A↔A, B↔F, C↔E, D↔D
export const pointMate = (i: number) => (i + 3) % 6; // P↔S, Q↔T, R↔U
export const mirror = (p: Pt): Pt => [-p[0], p[1]];
export const halfTurn = (p: Pt): Pt => [-p[0], -p[1]];

// Is the shape really symmetric: every vertex's mate is its image?
export const lineSymmetric = () => LINE_SHAPE.every((p, i) => { const q = LINE_SHAPE[lineMate(i)], m = mirror(p); return m[0] === q[0] && m[1] === q[1]; });
export const pointSymmetric = () => POINT_SHAPE.every((p, i) => { const q = POINT_SHAPE[pointMate(i)], h = halfTurn(p); return h[0] === q[0] && h[1] === q[1]; });

// Line mode, vertex i: on the axis, or where the segment to its mate meets the axis (G) and the two lengths.
export function lineInfo(i: number) {
  const p = LINE_SHAPE[i], j = lineMate(i);
  if (j === i) return { onAxis: true as const, mate: i };
  const G: Pt = [0, p[1]];
  return { onAxis: false as const, mate: j, G, toG: Math.abs(p[0]), mateToG: Math.abs(LINE_SHAPE[j][0]) };
}
// The two sides at vertex i (as vertex index pairs), and the sides they land on.
export const sidesAt = (i: number): [number, number][] => [[(i + 5) % 6, i], [i, (i + 1) % 6]];
export const mateSides = (i: number) => sidesAt(lineMate(i));

// Point mode, vertex i: its mate and the two distances from O, to one decimal place.
export function pointInfo(i: number) {
  const j = pointMate(i), p = POINT_SHAPE[i], q = POINT_SHAPE[j];
  return { mate: j, d: Math.round(Math.hypot(p[0], p[1]) * 10) / 10, mateD: Math.round(Math.hypot(q[0], q[1]) * 10) / 10 };
}
// A point turned deg degrees (counter-clockwise) about O.
export function turn(p: Pt, deg: number): Pt {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
}
// Does the turned shape cover the original (each turned vertex on some original vertex)?
export const covers = (deg: number) => POINT_SHAPE.every(p => { const q = turn(p, deg); return POINT_SHAPE.some(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < 1e-6); });
// The fold's x-scale for the right half at progress u (0 to 1): 1 → −1.
export const foldScale = (u: number) => 1 - 2 * Math.min(1, Math.max(0, u));
export const numText = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
