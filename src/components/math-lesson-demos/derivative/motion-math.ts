// The numbers behind derivative/motion's number-line demo (./motion.tsx): x = t³ − 9t² + 24t at t = k/20 (0 ≤ t ≤ 5), its
// velocity and acceleration, the direction and whether it speeds up judged on k (tests: tests/unit/math-demos-g4.test.mjs).

export const K_MAX = 100;
export const position = (t: number) => t ** 3 - 9 * t * t + 24 * t;
export const velocity = (t: number) => 3 * t * t - 18 * t + 24;
export const acceleration = (t: number) => 6 * t - 18;

export type Direction = 'right' | 'left' | 'still';
export type Pace = 'faster' | 'slower' | null;

const STILL = [40, 80]; // t = 2, 4: v = 0
const NO_ACCEL = 60; // t = 3: a = 0

export function direction(k: number): Direction {
  if (STILL.includes(k)) return 'still';
  return velocity(k / 20) > 0 ? 'right' : 'left';
}

// Speeding up when v and a have the same sign; nothing to say when v = 0 or a = 0.
export function pace(k: number): Pace {
  if (STILL.includes(k) || k === NO_ACCEL) return null;
  const t = k / 20;
  return velocity(t) * acceleration(t) > 0 ? 'faster' : 'slower';
}

// The arrow's length on the number line: |v| × 0.2, at least 0.3 so that its direction shows; none when v = 0.
export function arrowLength(k: number): number {
  if (STILL.includes(k)) return 0;
  return Math.max(0.3, Math.abs(velocity(k / 20)) * 0.2);
}
