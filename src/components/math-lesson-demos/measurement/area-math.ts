// measurement/area's demo (shear): a parallelogram (or triangle) on a 1 cm grid with base 6 cm and height 4 cm, its top
// side (or apex) moved sideways. Lengths in cm, the base from x = 0 to x = 6.

export const BASE = 6;
export const HEIGHT = 4;
export const SHIFT_MIN = -4; // the top side's left end, s
export const SHIFT_MAX = 4;
export const APEX_MIN = -4; // the triangle's apex, p
export const APEX_MAX = 10;

export type Pt = readonly [number, number];

// The slanted side's length when the top side starts at s (the same for both slanted sides).
export const slantSide = (s: number) => Math.hypot(s, HEIGHT);
// A triangle's left and right sides when its apex is at p.
export const triSides = (p: number): [number, number] => [Math.hypot(p, HEIGHT), Math.hypot(BASE - p, HEIGHT)];

// Rounded to one decimal place, as text ("4.1"); an exact whole number has no decimals ("5").
export function cmText(x: number) {
  const r = Math.round(x * 10) / 10;
  return Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : r.toFixed(1);
}
export const isWhole = (x: number) => Math.abs(x - Math.round(x)) < 1e-9;

// The parallelogram with its top side starting at s.
export const parallelogram = (s: number): Pt[] => [[0, 0], [BASE, 0], [s + BASE, HEIGHT], [s, HEIGHT]];

// The two right triangles that turn the parallelogram into the 6 × 4 rectangle: the one sticking out of the rectangle and
// the one missing from it (none when s = 0). They are congruent: legs |s| and 4.
export function shearTriangles(s: number): { out: Pt[]; gap: Pt[] } | null {
  if (s === 0) return null;
  const left: Pt[] = [[0, 0], [0, HEIGHT], [s, HEIGHT]];
  const right: Pt[] = [[BASE, 0], [BASE, HEIGHT], [s + BASE, HEIGHT]];
  return s > 0 ? { out: right, gap: left } : { out: left, gap: right };
}

// Where the base has to be extended (dotted) so that the height from x drops onto it: null when x is on the base.
export function baseExtension(x: number): [number, number] | null {
  if (x < 0) return [x, 0];
  if (x > BASE) return [BASE, x];
  return null;
}

export const area = (triangle: boolean) => (triangle ? (BASE * HEIGHT) / 2 : BASE * HEIGHT);
