// measurement/circle-area's demo (sectors): a circle of radius 5 cm cut into n equal sectors and laid out in a row,
// alternately pointing up and down. Lengths in cm; y points up, the row's apexes on y = 0 (up) and y = r·cos(θ/2) (down).

export const RADIUS = 5;
export const CUTS = [4, 8, 16, 32, 64] as const;
export const HALF_CIRCUMFERENCE = (RADIUS * 2 * 3.14) / 2; // 15.7, as the lesson computes it (π ≈ 3.14)

// The half-width h of a sector's chord: neighbouring apexes in the row are h apart.
export const step = (n: number) => RADIUS * Math.sin(Math.PI / n);
// The row's width (n + 1)·h and height r·(2 − cos(180°/n)) (the arcs stick out of the 5 cm band above and below).
export const rowWidth = (n: number) => (n + 1) * step(n);
export const rowHeight = (n: number) => RADIUS * (2 - Math.cos(Math.PI / n));
// The row's lowest and highest points (the down sectors' arcs dip below y = 0 when n is small).
export const rowBottom = (n: number) => RADIUS * Math.cos(Math.PI / n) - RADIUS;
export const rowTop = () => RADIUS;

// Sector i in the row: its apex and the direction (degrees, counter-clockwise from +x) its middle points. Even sectors
// point up (apex below), odd ones down (apex above); sector i's apex is i·h from the left end.
export function placed(n: number, i: number): { x: number; y: number; dir: number } {
  const up = i % 2 === 0;
  return { x: i * step(n), y: up ? 0 : RADIUS * Math.cos(Math.PI / n), dir: up ? 90 : -90 };
}
// Sector i in the circle (centre at the origin): it spans 360°/n starting at i·360°/n.
export const inCircle = (n: number, i: number) => ({ x: 0, y: 0, dir: (i + 0.5) * (360 / n) });

// The corners of sector i's straight sides in the row (for checking that neighbours share a side).
export function corners(n: number, i: number): [number, number][] {
  const { x, y, dir } = placed(n, i), a = Math.PI / n, d = (dir * Math.PI) / 180;
  return [[x, y], [x + RADIUS * Math.cos(d - a), y + RADIUS * Math.sin(d - a)], [x + RADIUS * Math.cos(d + a), y + RADIUS * Math.sin(d + a)]];
}

// The shortest turn from angle a to angle b (degrees), in (−180, 180].
export function turn(a: number, b: number) {
  let d = (b - a) % 360;
  if (d <= -180) d += 360;
  if (d > 180) d -= 360;
  return d;
}

// How far the row is from a rectangle, for the note under the figure.
export const note = (n: number): 'rough' | 'close' | null => (n === 4 ? 'rough' : n === 64 ? 'close' : null);
