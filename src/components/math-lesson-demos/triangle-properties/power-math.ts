// triangle-properties/power's demo math: the line ℓ through P at the angle φ (degrees, 0 to 180) to the x-axis, and
// where it meets the circle x² + y² = R². R = 4.5 and P(7.5, 0), so that ℓ through O gives the lesson's PA = 3,
// PB = 12 and the tangent PT = 6; inside, P(1.5, 0).

export type Pt = [number, number];
export const R = 4.5;
export const OUT: Pt = [7.5, 0];
export const IN: Pt = [1.5, 0];
// The tangent directions from P outside: sin φ = R / PO.
export const TANGENT = (Math.asin(R / OUT[0]) * 180) / Math.PI;
export const TANGENTS = [TANGENT, 180 - TANGENT] as const;

// |PO² − R²|: PA × PB for every line through P.
export const power = (p: Pt) => Math.abs(p[0] * p[0] + p[1] * p[1] - R * R);

export type Cut =
  | { kind: 'none' }
  | { kind: 'tangent'; T: Pt; PT: number }
  | { kind: 'two'; A: Pt; B: Pt; PA: number; PB: number; product: number };

export function cut(p: Pt, phi: number): Cut {
  const rad = (phi * Math.PI) / 180, u: Pt = [Math.cos(rad), Math.sin(rad)];
  const b = p[0] * u[0] + p[1] * u[1], c = p[0] * p[0] + p[1] * p[1] - R * R;
  const disc = b * b - c;
  // The tangent directions come from the button and are exact up to rounding.
  if (Math.abs(disc) < 1e-9) {
    const T: Pt = [p[0] - b * u[0], p[1] - b * u[1]];
    return { kind: 'tangent', T, PT: Math.abs(b) };
  }
  if (disc < 0) return { kind: 'none' };
  const at = (t: number): Pt => [p[0] + t * u[0], p[1] + t * u[1]];
  let t1 = -b - Math.sqrt(disc), t2 = -b + Math.sqrt(disc);
  // A is the nearer point; when both are as near (P inside, φ = 90°), A is the one with y > 0.
  if (Math.abs(Math.abs(t1) - Math.abs(t2)) < 0.005 ? at(t1)[1] < at(t2)[1] : Math.abs(t1) > Math.abs(t2)) [t1, t2] = [t2, t1];
  const PA = Math.abs(t1), PB = Math.abs(t2);
  return { kind: 'two', A: at(t1), B: at(t2), PA, PB, product: PA * PB };
}

// One step of φ from a key or a stepper button: to the next whole degree in the direction pressed (from the tangent's
// 36.87°, + gives 37° and − gives 36°), kept within 0°–179°.
export const stepPhi = (phi: number, dir: 1 | -1) =>
  Math.max(0, Math.min(179, dir > 0 ? Math.floor(phi) + 1 : Math.ceil(phi) - 1));
