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

// The p a stepper lands on: 0 (no parabola) is passed over to ±0.25 in the direction of travel (or away from the old p's
// sign when the direction is unknown), so that the buttons and the arrow keys can carry p across 0 and turn the parabola.
export function nextP(v: number, dir: number, old: number, step = 0.25): number {
  if (v !== 0) return v;
  return (dir !== 0 ? Math.sign(dir) : old < 0 ? 1 : -1) * step;
}
