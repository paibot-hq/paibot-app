// The numbers behind congruence/conditions' ssa demo (./conditions.tsx), apart so that the tests can check them. A is at
// the origin, C at (ca, 0); the ray from A makes the angle `deg` with AC; B is where the circle about C of radius bc meets
// the ray, at distance t from A: t² − 2t·ca·cos A + ca² − bc² = 0.

export type Ssa =
  | { kind: 'none' } // the circle does not reach the ray
  | { kind: 'right'; t: number } // it touches the ray: one triangle, right-angled at B
  | { kind: 'two'; near: number; far: number } // two triangles
  | { kind: 'one'; t: number; degenerate: boolean }; // one point on the ray (the other at A, or behind it)

export function ssa(ca: number, deg: number, bc: number): Ssa {
  const c = Math.cos(deg * Math.PI / 180), h = ca * Math.sin(deg * Math.PI / 180); // h: the distance from C to the ray's line
  const disc = bc * bc - h * h;
  if (disc < -1e-9) return { kind: 'none' };
  if (Math.abs(disc) <= 1e-9) return { kind: 'right', t: ca * c };
  const root = Math.sqrt(disc), near = ca * c - root, far = ca * c + root;
  if (near > 1e-9) return { kind: 'two', near, far };
  return { kind: 'one', t: far, degenerate: Math.abs(near) <= 1e-9 };
}

// The point at distance t along the ray from A (angle deg), and B for the included angle: CB = bc from C, deg above CA.
export const onRay = (t: number, deg: number): [number, number] => [t * Math.cos(deg * Math.PI / 180), t * Math.sin(deg * Math.PI / 180)];
export const includedB = (ca: number, deg: number, bc: number): [number, number] => [ca - bc * Math.cos(deg * Math.PI / 180), bc * Math.sin(deg * Math.PI / 180)];
