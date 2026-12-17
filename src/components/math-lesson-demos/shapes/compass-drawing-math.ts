// shapes/compass-drawing's demo (triangle-arcs): side BC of length a along the x-axis (B at the origin, y up), and the
// compass openings b (centred at B) and c (centred at C). Lengths in cm, multiples of 0.5.

export const START = { a: 6, b: 4.5, c: 3.5 };
export const PRESETS = [
  { key: 'start', a: 6, b: 4.5, c: 3.5 },
  { key: 'equilateral', a: 5, b: 5, c: 5 },
  { key: 'isosceles', a: 4, b: 6, c: 6 },
  { key: 'none', a: 6, b: 2, c: 3 },
] as const;
const EPS = 1e-9;

// Where the circle of radius r1 about (0, 0) meets the circle of radius r2 about (d, 0), above the axis:
// 'none' when they do not meet, 'line' when they meet only on the line through the centres (no triangle), else 'point'.
export type Meet = { kind: 'none' } | { kind: 'line'; x: number; y: 0 } | { kind: 'point'; x: number; y: number };
export function meet(d: number, r1: number, r2: number): Meet {
  if (r1 + r2 < d - EPS || Math.abs(r1 - r2) > d + EPS) return { kind: 'none' };
  const x = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  if (Math.abs(r1 + r2 - d) < EPS || Math.abs(Math.abs(r1 - r2) - d) < EPS) return { kind: 'line', x, y: 0 };
  return { kind: 'point', x, y: Math.sqrt(Math.max(0, r1 * r1 - x * x)) };
}

// What kind of triangle the three sides make (they are known to make one).
export function kind(a: number, b: number, c: number): 'equilateral' | 'isosceles' | 'scalene' {
  if (a === b && b === c) return 'equilateral';
  return a === b || b === c || a === c ? 'isosceles' : 'scalene';
}

// The arcs drawn: 25° either side of the meeting point (seen from each centre), or of the top of each circle when they do
// not meet; only the part above the line (y ≥ 0). Angles in degrees, counter-clockwise from +x.
export function arcs(a: number, b: number, c: number): { cx: number; r: number; from: number; to: number }[] {
  const m = meet(a, b, c);
  const around = (cx: number, r: number, mid: number) => ({ cx, r, from: Math.max(0, mid - 25), to: Math.min(180, mid + 25) });
  if (m.kind === 'none') return [around(0, b, 90), around(a, c, 90)];
  const fromB = (Math.atan2(m.y, m.x) * 180) / Math.PI, fromC = (Math.atan2(m.y, m.x - a) * 180) / Math.PI;
  return [around(0, b, fromB), around(a, c, fromC)];
}

// Points along an arc (for fitting the view).
export function arcPoints(arc: { cx: number; r: number; from: number; to: number }, n = 12): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = ((arc.from + ((arc.to - arc.from) * i) / n) * Math.PI) / 180;
    return [arc.cx + arc.r * Math.cos(t), arc.r * Math.sin(t)];
  });
}

// The px per cm that fits B, C, A and the arcs in a 320 × 200px frame (with room for labels), at most 30.
export function fitScale(a: number, b: number, c: number, w = 320, h = 200, pad = 26) {
  const ps: [number, number][] = [[0, 0], [a, 0], ...arcs(a, b, c).flatMap(arc => arcPoints(arc))];
  const m = meet(a, b, c);
  if (m.kind !== 'none') ps.push([m.x, m.y]);
  const xs = ps.map(p => p[0]), ys = ps.map(p => p[1]);
  const spanX = Math.max(...xs) - Math.min(...xs), spanY = Math.max(...ys) - Math.min(...ys);
  return { scale: Math.min(30, (w - 2 * pad) / spanX, (h - 2 * pad) / Math.max(spanY, 1e-9)), minX: Math.min(...xs), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

export const numText = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
