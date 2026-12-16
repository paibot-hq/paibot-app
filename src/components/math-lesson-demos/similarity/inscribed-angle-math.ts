// The numbers behind similarity/inscribed-angle's drag-p demo (./inscribed-angle.tsx), apart so that the tests can check
// them. Positions on the circle are degrees counterclockwise from the right; A is fixed at 215°, B is A + c (the central
// angle c, 30° to 180°, even), P anywhere else on the circle.

export const A_AT = 215;
export const GAP = 4; // P never comes within 4° of A or B
export const mod = (x: number, n = 360) => ((x % n) + n) % n;

// Whether P is on the arc from A counterclockwise to B (the arc the central angle c stands on).
export const onArc = (p: number, c: number) => { const r = mod(p - A_AT); return r > 0 && r < c; };

// The inscribed angle ∠APB in theory: half the central angle of the arc not containing P.
export const inscribed = (p: number, c: number) => (onArc(p, c) ? 180 - c / 2 : c / 2);

// The same angle measured from the points themselves (any radius), for checking.
export function measured(p: number, c: number) {
  const pt = (deg: number) => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
  const P = pt(p), A = pt(A_AT), B = pt(A_AT + c);
  const u = [A[0] - P[0], A[1] - P[1]], v = [B[0] - P[0], B[1] - P[1]];
  return Math.acos((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]))) * 180 / Math.PI;
}

// P moved to `next`, kept 4° away from A and B: inside that gap it stops on the side it came from.
export function moveP(prev: number, next: number, c: number) {
  for (const at of [A_AT, A_AT + c]) {
    const d = mod(next - at + 180) - 180; // −180..180
    if (Math.abs(d) < GAP) {
      const side = mod(prev - at + 180) - 180;
      return mod(at + (side >= 0 ? GAP : -GAP));
    }
  }
  return mod(next);
}

// The central angle when B is dragged to `deg`: snapped to 2°, kept within 30°–180°, and stopped 4° before P (B does not
// jump over P).
export function moveB(prevC: number, deg: number, p: number) {
  const r = mod(deg - A_AT);
  let c = r > 180 ? (r > 270 ? 30 : 180) : Math.max(30, Math.round(r / 2) * 2);
  const rel = mod(p - A_AT);
  if (rel > 30 - GAP && rel < 180 + GAP) {
    if (prevC < rel && c > rel - GAP) c = Math.floor((rel - GAP) / 2) * 2;
    else if (prevC > rel && c < rel + GAP) c = Math.ceil((rel + GAP) / 2) * 2;
  }
  return Math.max(30, Math.min(180, c));
}
