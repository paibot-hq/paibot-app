// The formulas behind quadratic-function/graph's shift demo (./graph.tsx), tested in tests/unit/math-demos-g3.test.mjs.

import { MINUS, dec, fracAbs, fracOrDec, poly } from '../linear-function/kit/format.ts';

// a in front of a bracket or x²: "", "−", "2", "(1/2)", "−(1/2)".
export function coefText(a: number): string {
  if (a === 1) return '';
  if (a === -1) return MINUS;
  const s = fracOrDec(Math.abs(a));
  return (a < 0 ? MINUS : '') + (s.includes('/') ? `(${s})` : s);
}

// y = a(x − p)² + q, with x² alone when p = 0 and no constant when q = 0: "y = (1/2)(x − 2)² − 1".
export function vertexForm(a: number, p: number, q: number): string {
  const sq = p === 0 ? 'x²' : `(x ${p > 0 ? MINUS : '+'} ${dec(Math.abs(p))})²`;
  const tail = q === 0 ? '' : ` ${q > 0 ? '+' : MINUS} ${dec(Math.abs(q))}`;
  return `y = ${coefText(a)}${sq}${tail}`;
}

// The same expanded, y = ax² + bx + c with b = −2ap and c = ap² + q, as fractions: "y = (1/2)x² − x + 1/2".
export function expanded(a: number, p: number, q: number): string {
  return `y = ${poly([[a, 'x²'], [-2 * a * p, 'x'], [a * p * p + q, '']], fracAbs)}`;
}
