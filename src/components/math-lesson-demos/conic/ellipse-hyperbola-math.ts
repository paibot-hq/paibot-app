// The numbers behind conic/ellipse-hyperbola's foci demo (./ellipse-hyperbola.tsx), tested in
// tests/unit/math-demos-g3.test.mjs.

type V = readonly [number, number];
export type Kind = 'ellipse' | 'hyperbola';
export const LIM = 6.5; // P stays where |x| ≤ 6.5 and |y| ≤ 6.5

// b from a and c: √(a² − c²) for an ellipse (c < a), √(c² − a²) for a hyperbola (c > a).
export const bOf = (kind: Kind, a: number, c: number) => Math.sqrt(Math.abs(a * a - c * c));

// The largest |y| that P may take on the hyperbola's branches inside the window.
export const yMax = (a: number, b: number) => Math.min(LIM, b * Math.sqrt(Math.max(0, (LIM / a) ** 2 - 1)));

// The point of the hyperbola x²/a² − y²/b² = 1 at height y on the branch of `side` (±1), y kept within the window.
export function onHyperbola(a: number, b: number, side: number, y: number): [number, number] {
  const m = yMax(a, b), yy = Math.max(-m, Math.min(m, y));
  return [side * a * Math.sqrt(1 + (yy / b) ** 2), yy];
}

// The point of the curve in the direction of angle φ from the origin (an ellipse always has one; a hyperbola only between
// its asymptotes, else the right vertex), moved along the curve into the window.
export function atAngle(kind: Kind, a: number, b: number, phi: number): [number, number] {
  const cs = Math.cos(phi), sn = Math.sin(phi);
  if (kind === 'ellipse') {
    const r = 1 / Math.sqrt((cs / a) ** 2 + (sn / b) ** 2);
    return [r * cs, r * sn];
  }
  const den = (cs / a) ** 2 - (sn / b) ** 2;
  if (den <= 1e-12) return [a, 0];
  const r = 1 / Math.sqrt(den);
  return onHyperbola(a, b, Math.sign(cs), r * sn);
}

// The point of the curve nearest (roughly) to where the finger is.
export function nearest(kind: Kind, a: number, b: number, at: V): [number, number] {
  if (kind === 'ellipse') {
    const t = Math.atan2(at[1] / b, at[0] / a);
    return [a * Math.cos(t), b * Math.sin(t)];
  }
  return onHyperbola(a, b, at[0] >= 0 ? 1 : -1, at[1]);
}

// PF and PF' for the foci (±c, 0).
export const dists = (P: V, c: number): [number, number] => [Math.hypot(P[0] - c, P[1]), Math.hypot(P[0] + c, P[1])];
