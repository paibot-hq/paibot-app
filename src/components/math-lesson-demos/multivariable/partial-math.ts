// The numbers behind multivariable/partial's slice demo (./partial.tsx): three functions z = f(x, y) on −3 ≤ x, y ≤ 3, their
// partial derivatives, and contour lines by marching squares (tests: tests/unit/math-demos-g4.test.mjs).

export interface Surface {
  key: 'x2y' | 'bowl' | 'saddle';
  label: string;
  f: (x: number, y: number) => number;
  fx: (x: number, y: number) => number;
  fy: (x: number, y: number) => number;
  z: [number, number]; // the cross-section graph's vertical range (f's range on the square)
  levels: readonly number[];
  // Where the level z = 0 is made of straight lines through the origin (x²y: both axes; x² − y²: y = ±x), those lines,
  // drawn as they are: marching squares meets corners exactly on 0 there and draws them doubled or bent.
  zeroLines?: readonly [number, number, number, number][];
}

export const SURFACES: readonly Surface[] = [
  { key: 'x2y', label: 'z = x²y', f: (x, y) => x * x * y, fx: (x, y) => 2 * x * y, fy: x => x * x, z: [-27, 27], levels: [-20, -12, -6, -2, 0, 2, 6, 12, 20],
    zeroLines: [[-3, 0, 3, 0], [0, -3, 0, 3]] },
  { key: 'bowl', label: 'z = 9 − x² − 2y²', f: (x, y) => 9 - x * x - 2 * y * y, fx: x => -2 * x, fy: (_x, y) => -4 * y, z: [-18, 9], levels: [-15, -10, -5, 0, 3, 6, 8] },
  { key: 'saddle', label: 'z = x² − y²', f: (x, y) => x * x - y * y, fx: x => 2 * x, fy: (_x, y) => -2 * y, z: [-9, 9], levels: [-7, -5, -3, -1, 0, 1, 3, 5, 7],
    zeroLines: [[-3, -3, 3, 3], [-3, 3, 3, -3]] },
];

export const R = 3; // −3 ≤ x, y ≤ 3
export const SNAP = 0.5;
export const snap = (v: number) => Math.max(-R, Math.min(R, Math.round(v / SNAP) * SNAP));
// P starts where the lesson's example is: x²y cut at y = 3, slope 12 at x = 2.
export const P0: [number, number] = [2, 3];

// The segments of each contour level: the straight zero lines where the surface has them, marching squares otherwise.
export const levelLines = (s: Surface) => s.levels.map(level => ({ level, segs: level === 0 && s.zeroLines ? [...s.zeroLines] : contour(s.f, level) }));

// The segments of the level curve f = level, on an n × n grid over the square ([x1, y1, x2, y2] in the plane).
export function contour(f: (x: number, y: number) => number, level: number, n = 48): [number, number, number, number][] {
  const step = 2 * R / n, out: [number, number, number, number][] = [];
  const at = (i: number) => -R + i * step;
  const v = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => f(at(i), at(j)) - level));
  // Where the level crosses an edge between two corners (linear between them).
  const cross = (xa: number, ya: number, va: number, xb: number, yb: number, vb: number): [number, number] => {
    const s = va / (va - vb);
    return [xa + s * (xb - xa), ya + s * (yb - ya)];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    // Corners: a (i, j), b (i+1, j), c (i+1, j+1), d (i, j+1); a value of exactly 0 counts as above.
    const xa = at(i), xb = at(i + 1), ya = at(j), yb = at(j + 1);
    const va = v[i][j], vb = v[i + 1][j], vc = v[i + 1][j + 1], vd = v[i][j + 1];
    const pts: [number, number][] = [];
    if ((va >= 0) !== (vb >= 0)) pts.push(cross(xa, ya, va, xb, ya, vb));
    if ((vb >= 0) !== (vc >= 0)) pts.push(cross(xb, ya, vb, xb, yb, vc));
    if ((vc >= 0) !== (vd >= 0)) pts.push(cross(xb, yb, vc, xa, yb, vd));
    if ((vd >= 0) !== (va >= 0)) pts.push(cross(xa, yb, vd, xa, ya, va));
    if (pts.length === 2) out.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
    else if (pts.length === 4) {
      // A saddle cell: pair the crossings by the value at the centre.
      const centre = (va + vb + vc + vd) / 4 >= 0;
      const [p, q, r, s] = pts;
      if (centre === (va >= 0)) { out.push([p[0], p[1], q[0], q[1]], [r[0], r[1], s[0], s[1]]); } else { out.push([p[0], p[1], s[0], s[1]], [q[0], q[1], r[0], r[1]]); }
    }
  }
  return out;
}
