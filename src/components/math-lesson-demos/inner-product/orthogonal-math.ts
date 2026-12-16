// The numbers behind inner-product/orthogonal's onb-coords demo (./orthogonal.tsx), tested in
// tests/unit/math-demos-g3.test.mjs.

type V = readonly [number, number];

// The orthonormal basis e₁ = (cos θ, sin θ), e₂ = (−sin θ, cos θ), θ in degrees.
export function onb(deg: number): [V, V] {
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return [[c, s], [-s, c]];
}

// The coefficients of x with respect to an orthonormal basis: c₁ = x·e₁, c₂ = x·e₂, each taken as 0 below 0.005.
export function coefs(e1: V, e2: V, x: V): [number, number] {
  const z = (c: number) => (Math.abs(c) < 0.005 ? 0 : c);
  return [z(x[0] * e1[0] + x[1] * e1[1]), z(x[0] * e2[0] + x[1] * e2[1])];
}
