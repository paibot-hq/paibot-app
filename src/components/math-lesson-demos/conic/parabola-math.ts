// The numbers behind conic/parabola's focus-directrix demo (./parabola.tsx), tested in tests/unit/math-demos-g3.test.mjs.

import { dec } from '../linear-function/kit/format.ts';

// The largest |y| that P may take on y² = 4px: |y| ≤ 6, and |x| = y²/(4|p|) ≤ 7.
export const yMax = (p: number) => Math.min(6, Math.sqrt(28 * Math.abs(p)));

// P on y² = 4px at height y (kept within the window), with PF and PH (H on the directrix x = −p).
export function point(p: number, y: number) {
  const m = yMax(p), yy = Math.max(-m, Math.min(m, y)), x = (yy * yy) / (4 * p);
  return { x, y: yy, PF: Math.hypot(x - p, yy), PH: Math.abs(x + p) };
}

// "y² = 4x", "y² = −20x", "y² = x", "y² = −x".
export function equation(p: number): string {
  const k = 4 * p, a = Math.abs(k);
  return `y² = ${k < 0 ? '−' : ''}${a === 1 ? '' : dec(a)}x`;
}
