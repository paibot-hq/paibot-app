// The numbers behind angles/parallel's tilt demo (./parallel.tsx), apart so that the tests can check them
// (tests/unit/math-demos-g6.test.mjs). Angles are in degrees: n's direction is measured from ℓ's rightward direction,
// counterclockwise; m's tilt is positive when m rises to the right.

export type AnglePair = 'corresponding' | 'alternate' | 'interior';

// The two angles the figure marks, at P (on ℓ) and at Q (on m), for the pair chosen.
export function pairAngles(pair: AnglePair, nDir: number, tilt: number) {
  if (pair === 'corresponding') return { p: nDir, q: nDir - tilt }; // upper right at P and at Q
  if (pair === 'alternate') return { p: 180 - nDir, q: 180 - nDir + tilt }; // lower right at P, upper left at Q
  return { p: 180 - nDir, q: nDir - tilt }; // lower right at P, upper right at Q (same side, between the lines)
}

// Parallel exactly when the tilt is 0; otherwise the side on which ℓ and m meet.
export const meetSide = (tilt: number): 'parallel' | 'right' | 'left' => (tilt === 0 ? 'parallel' : tilt > 0 ? 'right' : 'left');

// Where Q is on n: n passes P (x = px, y = ly) and Q is `drop` pixels below (SVG y grows downward).
export const qX = (px: number, drop: number, nDir: number) => px - drop * Math.cos(nDir * Math.PI / 180) / Math.sin(nDir * Math.PI / 180);
