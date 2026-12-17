// shapes/angles's demo (protractor): two sides from the centre of a half-circle protractor, each at a mark of the outer row
// (0° at the left end, 180° at the right). The inner row counts the other way.

export const START = [10, 75] as const;
export const PRESETS = [[0, 140], [45, 90], [60, 160]] as const;
export const STEP = 5;

export const inner = (outer: number) => 180 - outer;
// The angle between two sides, read in one row: the larger mark minus the smaller.
export const between = (a: number, b: number) => Math.abs(a - b);
// The side's direction on the page: degrees counter-clockwise from the right end (outer 0° points left, 180°).
export const direction = (outer: number) => 180 - outer;

// The outer mark under a point (dx right, dy up from the centre), not rounded; below the straight edge it stays at the
// nearer end.
export function markAt(dx: number, dy: number) {
  let phi = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (phi < 0) phi = phi > -90 ? 0 : 180;
  return 180 - phi;
}
// A mark rounded to the 5° steps, kept within 0°–180°.
export const snapMark = (mark: number) => Math.min(180, Math.max(0, Math.round(mark / STEP) * STEP));
// The outer mark nearest a point, in steps of 5°.
export const outerAt = (dx: number, dy: number) => snapMark(markAt(dx, dy));
// Dragging a knob keeps the offset between the finger and the side that it had when the knob was grabbed, so grabbing
// it off-centre does not make the side jump: `grab` is the mark under the finger then, `start` the side's mark.
export const dragMark = (start: number, grab: number, now: number) => snapMark(start + now - grab);

// What the third line says: the sides on one another, a straight line, side 1 on the 0° line, or a subtraction.
export type Reading = { kind: 'same' } | { kind: 'straight' } | { kind: 'zero'; angle: number } | { kind: 'diff'; big: number; small: number; angle: number };
export function reading(a: number, b: number): Reading {
  if (a === b) return { kind: 'same' };
  if (between(a, b) === 180) return { kind: 'straight' };
  if (a === 0) return { kind: 'zero', angle: b };
  return { kind: 'diff', big: Math.max(a, b), small: Math.min(a, b), angle: between(a, b) };
}

// Whether the two tip labels are too close to stand apart (less than 15° between the sides).
export const tipsMerge = (a: number, b: number) => between(a, b) < 15;
