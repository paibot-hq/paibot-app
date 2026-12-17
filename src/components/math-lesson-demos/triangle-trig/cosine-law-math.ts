// triangle-trig/cosine-law's demo math: a = CB = 4 and b = CA = 3 fixed, C at the origin and B(4, 0), A at the angle C
// (degrees) from CB. c² = a² + b² − 2ab cos C = 25 − 24 cos C.

export const a = 4, b = 3;
export const MIN = 10, MAX = 170;
export const SUM = a * a + b * b; // 25
const rad = (deg: number) => (deg * Math.PI) / 180;

export const pointA = (c: number): [number, number] => [b * Math.cos(rad(c)), b * Math.sin(rad(c))];
export const twoAbCos = (c: number) => 2 * a * b * Math.cos(rad(c));
export const c2 = (c: number) => SUM - twoAbCos(c);
// The sign of a² + b² − c² = 2ab cos C, read at whole degrees.
export const kind = (c: number): 'acute' | 'right' | 'obtuse' => (c === 90 ? 'right' : c < 90 ? 'acute' : 'obtuse');

export function angleOf(x: number, y: number) {
  let deg = Math.round((Math.atan2(y, x) * 180) / Math.PI);
  if (deg < 0) deg = x >= 0 ? MIN : MAX;
  return Math.max(MIN, Math.min(MAX, deg));
}
