// The numbers behind coordinate-geometry/locus's apollonius demo (./locus.tsx), apart so that the tests can check them:
// A(0, 0), B(b, 0) and the points P with PA/PB = k. For k ≠ 1 they form the circle with centre (b·k²/(k² − 1), 0) and
// radius b·k/|k² − 1|, whose diameter runs from the point dividing AB internally in k : 1 to the one dividing it
// externally; for k = 1, the perpendicular bisector x = b/2.

export function apollonius(k: number, b = 3) {
  const inner = b * k / (k + 1);
  if (Math.abs(k - 1) < 1e-9) return { kind: 'line' as const, x: b / 2, inner };
  return { kind: 'circle' as const, cx: b * k * k / (k * k - 1), r: b * k / Math.abs(k * k - 1), inner, outer: b * k / (k - 1) };
}

export const pointAt = (cx: number, r: number, deg: number): [number, number] => [cx + r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];
export const ratio = ([x, y]: readonly [number, number], b = 3) => Math.hypot(x, y) / Math.hypot(x - b, y);
