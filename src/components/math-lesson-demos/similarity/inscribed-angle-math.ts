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

// The central angle when B is moved to `deg` (a drag, a key or the stepper): snapped to 2° and kept within 30°–180°. B
// does not jump over P: if P is in B's way (or would come within 4° of it), B pushes P along, 4° ahead of it, so P stays
// on the side of B it was on. Returns the new central angle and P.
export function moveB(prevC: number, deg: number, p: number) {
  const r = mod(deg - A_AT);
  const c = Math.max(30, Math.min(180, r > 180 ? (r > 270 ? 30 : 180) : Math.round(r / 2) * 2));
  const rel = mod(p - A_AT);
  if (rel < prevC && rel > c - GAP) return { c, p: mod(A_AT + c - GAP) }; // P on arc AB, B closing in from above
  if (rel > prevC && rel < c + GAP) return { c, p: mod(A_AT + c + GAP) }; // P past B, B opening towards it
  return { c, p };
}
