// The numbers behind trig/radian's arc demo (./radian.tsx), tested in tests/unit/math-demos-g3.test.mjs.

const STEP = Math.PI / 12, TWO_PI = 2 * Math.PI;

// The ticks along an arc of θ radians, one per radius-length (1, 2, …), and the length left after the last one.
export function arcTicks(theta: number): { marks: number[]; rest: number } {
  const n = Math.floor(theta + 1e-9);
  return { marks: Array.from({ length: n }, (_, i) => i + 1), rest: theta - n };
}

// The angle in 0…2π (a multiple of π/12) that a drag to the direction `a` (atan2, −π…π) gives, coming from `old`: it does
// not jump across 0 / 2π, but stops there.
export function dragAngle(old: number, a: number): number {
  let x = a < 0 ? a + TWO_PI : a;
  if (old > 1.5 * Math.PI && x < Math.PI / 2) x = TWO_PI;
  else if (old < Math.PI / 2 && x > 1.5 * Math.PI) x = 0;
  return Math.min(TWO_PI, Math.max(0, Math.round(x / STEP) * STEP));
}
