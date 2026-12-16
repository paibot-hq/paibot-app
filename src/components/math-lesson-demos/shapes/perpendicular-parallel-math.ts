// shapes/perpendicular-parallel's demo (transversal): line a horizontal, line c crossing it at 60°, line b through P (on c,
// 3 cm above a) turned −30° to 30° from horizontal. Page coordinates (px, y down); 30px = 1 cm.

export type Pt = readonly [number, number];
export const W = 320, H = 220;
export const A_Y = H - 60; // line a
export const X0: Pt = [130, A_Y]; // where c crosses a
export const C_ANGLE = 60;
export const GAP = 90; // 3 cm: P is this far above a
export const P: Pt = [X0[0] + GAP / Math.tan((C_ANGLE * Math.PI) / 180), A_Y - GAP];
export const MIN_TURN = -30, MAX_TURN = 30, STEP = 5, START_TURN = 15;

// The angle at P between b (to the right) and c (up): 60° minus b's turn.
export const angleAtP = (turn: number) => C_ANGLE - turn;
export const isParallel = (turn: number) => turn === 0;

// Where b meets a (page x), or null when they are parallel.
export function meetX(turn: number) {
  if (turn === 0) return null;
  return P[0] - GAP / Math.tan((turn * Math.PI) / 180);
}
// Which side they meet on, and whether that point is inside the figure.
export function meeting(turn: number): { x: number; inside: boolean; side: 'left' | 'right' } | null {
  const x = meetX(turn);
  if (x === null) return null;
  return { x, inside: x >= 0 && x <= W, side: turn > 0 ? 'left' : 'right' };
}
// The angle nearest a pointer at (dx right, dy up) from P, in steps of 5°, kept within ±30°.
export function turnAt(dx: number, dy: number) {
  if (dx <= 0) return dy >= 0 ? MAX_TURN : MIN_TURN;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return Math.min(MAX_TURN, Math.max(MIN_TURN, Math.round(deg / STEP) * STEP));
}
// The angle of the pointer (dx right, dy up) seen from P, in degrees, not rounded; left of P it points straight up or down.
export function angleAt(dx: number, dy: number) {
  if (dx <= 0) return dy >= 0 ? 90 : -90;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}
// Dragging the knob keeps the offset between the finger and line b that it had when the knob was grabbed (`grab` is the
// pointer's angle then, `start` the turn), so grabbing it off-centre does not make the line jump. 5° steps, within ±30°.
export const dragTurn = (start: number, grab: number, now: number) =>
  Math.min(MAX_TURN, Math.max(MIN_TURN, Math.round((start + now - grab) / STEP) * STEP));
