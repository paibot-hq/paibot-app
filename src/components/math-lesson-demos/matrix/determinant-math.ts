// The numbers behind matrix/determinant's parallelogram demos (./determinant.tsx), tested in
// tests/unit/math-demos-g3.test.mjs.

// The range of one component of a column tip: −3…3, and the fourth vertex (that component plus the other column's) kept
// within −4…4.
export const span = (other: number): [number, number] => [Math.max(-3, -4 - other), Math.min(3, 4 - other)];

// The rectangle (a + b) × (c + d) around the parallelogram of (a, c) and (b, d), less the six pieces around it: two
// triangles ac/2, two triangles bd/2 and two rectangles bc. Drawn only when a, b, c, d > 0 and det > 0.
export function pieces(a: number, b: number, c: number, d: number) {
  const det = a * d - b * c;
  const ok = a > 0 && b > 0 && c > 0 && d > 0 && det > 0;
  const rect = (a + b) * (c + d);
  return { ok, det, rect, ac2: a * c / 2, bd2: b * d / 2, bc: b * c, rest: rect - a * c - b * d - 2 * b * c };
}
