// The numbers behind pythagoras/sides' squares demo (./sides.tsx), apart so that the tests can check them: the triangle
// with CB = a, CA = b and the angle C between them, and the squares on its three sides.

export type Pt = [number, number];

// C at the origin, A along the x-axis, B at the angle C (degrees) from CA.
export function triangle(a: number, b: number, deg: number) {
  const t = deg * Math.PI / 180;
  const C: Pt = [0, 0], A: Pt = [b, 0], B: Pt = [a * Math.cos(t), a * Math.sin(t)];
  return { A, B, C, c2: a * a + b * b - 2 * a * b * Math.cos(t) };
}

// The square on side pq, on the side away from r: its four corners (p, q, then the two outer ones) and its outward normal.
export function outerSquare(p: Pt, q: Pt, r: Pt) {
  const dx = q[0] - p[0], dy = q[1] - p[1];
  let n: Pt = [-dy, dx];
  if (n[0] * (r[0] - p[0]) + n[1] * (r[1] - p[1]) > 0) n = [dy, -dx];
  const len = Math.hypot(dx, dy), unit: Pt = [n[0] / len, n[1] / len];
  return { corners: [p, q, [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]] as Pt[], unit };
}

// How a² + b² compares with c²: 'equal' only for a right angle (c² rounded may look equal when it is not).
export const compare = (deg: number) => (deg === 90 ? 'equal' : deg < 90 ? 'greater' : 'less');

// c² as the square shows it: a whole number as it is, otherwise one decimal place (two when C is not a right angle).
export function c2Text(c2: number, deg: number) {
  if (deg !== 90) return c2.toFixed(2);
  return Math.abs(c2 - Math.round(c2)) < 1e-9 ? String(Math.round(c2)) : c2.toFixed(1);
}

// √n simplified when n is a whole number: s√t, or s when n is a perfect square.
export function sqrtText(n: number) {
  let s = 1, t = Math.round(n);
  for (let p = 2; p * p <= t; p++) while (t % (p * p) === 0) { t /= p * p; s *= p; }
  return t === 1 ? String(s) : s === 1 ? `√${t}` : `${s}√${t}`;
}

// c = √(a² + b²) written out for the verdict: "10" when whole, "√8 = 2√2" when the root simplifies, "√13" otherwise; with
// the decimal (two places) when it is not whole.
export function cText(sum: number) {
  const root = sqrtText(sum), whole = !root.includes('√');
  return { exact: whole ? `√${sum} = ${root}` : root === `√${sum}` ? root : `√${sum} = ${root}`, about: whole ? null : Math.sqrt(sum).toFixed(2) };
}
