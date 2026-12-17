// expansion/sum-difference's cut-square demo: a square of side a with a square of side b cut from its corner; the
// L-shape cut in two and laid out again as an (a − b) × (a + b) rectangle.

export const A_MIN = 2, A_MAX = 10;
export const clampB = (a: number, b: number) => Math.min(a - 1, Math.max(1, b));
// px a unit: both shapes fit 300px.
export const unit = (a: number, b: number) => Math.min(24, Math.floor(300 / (a + b)));

// "a² − b² = 36 − 4 = 32" and "(a + b)(a − b) = 8 × 4 = 32" (with the letters given).
export function cutText(a: number, b: number, letters: readonly [string, string] = ['a', 'b']) {
  const [p, q] = letters;
  return {
    before: `${p}² − ${q}² = ${a * a} − ${b * b} = ${a * a - b * b}`,
    after: `(${p} + ${q})(${p} − ${q}) = ${a + b} × ${a - b} = ${(a + b) * (a - b)}`,
  };
}
