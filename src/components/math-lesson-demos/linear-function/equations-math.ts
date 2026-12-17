// The numbers behind linear-function/equations' two-lines demo (./equations.tsx), tested in tests/unit/math-demos-g3.test.mjs.

export type Meet =
  | { kind: 'one'; x: number; y: number }
  | { kind: 'parallel'; gap: number } // gap = n1 − n2
  | { kind: 'same' };

// Where y = m1 x + n1 and y = m2 x + n2 meet: one point, none (parallel) or every point (the same line).
export function meet(m1: number, n1: number, m2: number, n2: number): Meet {
  if (Math.abs(m1 - m2) < 1e-12) return Math.abs(n1 - n2) < 1e-12 ? { kind: 'same' } : { kind: 'parallel', gap: n1 - n2 };
  const x = (n2 - n1) / (m1 - m2);
  return { kind: 'one', x, y: m1 * x + n1 };
}

// Where the line y = m x + n leaves the window [−r, r]² on its right: the point with the largest x inside it (for the
// line's label), or null when the line misses the window.
export function rightExit(m: number, n: number, r: number): [number, number] | null {
  const yr = m * r + n;
  if (Math.abs(yr) <= r) return [r, yr];
  if (m === 0) return null;
  const x = ((yr > 0 ? r : -r) - n) / m;
  return Math.abs(x) <= r ? [x, yr > 0 ? r : -r] : null;
}

// The arrow for the vertical gap between the parallel lines y = m x + n1 (ℓ₁) and y = m x + n2 (ℓ₂), at x (the y-axis by
// default): from ℓ₂ to ℓ₁, both ends on the lines, so that its length is |n1 − n2| wherever it is drawn.
export function gapArrow(m: number, n1: number, n2: number, x = 0): [[number, number], [number, number]] {
  return [[x, m * x + n2], [x, m * x + n1]];
}
