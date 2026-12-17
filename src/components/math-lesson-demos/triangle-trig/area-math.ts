// triangle-trig/area's demo math: C at the origin, B(5, 0) (a = 5) and A on the circle of radius b = 4 about C, at the
// angle C (degrees).

export const a = 5, b = 4;
export const MIN = 5, MAX = 175;
export const rad = (deg: number) => (deg * Math.PI) / 180;

export const pointA = (c: number): [number, number] => [b * Math.cos(rad(c)), b * Math.sin(rad(c))];
export const height = (c: number) => b * Math.sin(rad(c));
export const area = (c: number) => (a * b * Math.sin(rad(c))) / 2;
export const flip = (c: number) => 180 - c;

// sin C exactly, for the angles whose sine has a simple form.
const EXACT: Record<number, { sin: string; area: string }> = {
  30: { sin: '1/2', area: '5' }, 150: { sin: '1/2', area: '5' },
  45: { sin: '√2/2', area: '5√2' }, 135: { sin: '√2/2', area: '5√2' },
  60: { sin: '√3/2', area: '5√3' }, 120: { sin: '√3/2', area: '5√3' },
  90: { sin: '1', area: '10' },
};
export const exact = (c: number) => EXACT[c] ?? null;

// The angle of the point (x, y) about C, kept between MIN and MAX (a point below the x-axis goes to the nearer end).
export function angleOf(x: number, y: number) {
  let deg = Math.round((Math.atan2(y, x) * 180) / Math.PI);
  if (deg < 0) deg = x >= 0 ? MIN : MAX;
  return Math.max(MIN, Math.min(MAX, deg));
}
