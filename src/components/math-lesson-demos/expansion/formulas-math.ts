// expansion/formulas's area demos: (x + a)(x + b) as a rectangle cut into x², bx, ax and ab, and its square forms
// (x + a)² (expansion/square) and x² + 2ax + a² = (x + a)² (factorization/perfect-square).

// "6x", "x" for 1.
export const term = (k: number) => (k === 1 ? 'x' : `${k}x`);

export const expandText = (a: number, b: number) =>
  [`(x + ${a})(x + ${b})`, `x² + ${term(b)} + ${term(a)} + ${a * b}`, `x² + ${term(a + b)} + ${a * b}`] as const;
export const squareText = (a: number) =>
  [`(x + ${a})²`, `x² + ${term(a)} + ${term(a)} + ${a * a}`, `x² + ${term(2 * a)} + ${a * a}`] as const;
export const factorText = (a: number) =>
  [`x² + ${term(2 * a)} + ${a * a}`, `x² + ${term(a)} + ${term(a)} + ${a * a}`, `(x + ${a})²`] as const;
export const mergeText = (a: number, b: number) => `${term(b)} + ${term(a)} = ${term(a + b)}`;

export const UNIT = 16; // px a mark
export const A_MIN = 1, A_MAX = 9, X_MIN = 3, X_MAX = 8;
