// inequality/quadratic's shift demos: y = x² − 4x + k, its discriminant D = 16 − 4k, the roots 2 ± √(4 − k), and the
// solution of x² − 4x + k (op) 0.

export type Op = '>' | '>=' | '<' | '<=';
export const disc = (k: number) => 16 - 4 * k;

// The roots, exact (2 ± √(4 − k)) and as numbers.
export function roots(k: number) {
  const s = 4 - k;
  if (s < 0) return null;
  const r = Math.sqrt(s);
  const whole = Math.abs(r - Math.round(r)) < 1e-9;
  return { lo: 2 - r, hi: 2 + r, double: s === 0, whole, radicand: s };
}

const minus = (s: string) => s.replace(/-/g, '−');
// To 2 decimals, trailing zeros dropped (−0.5, 0.27, 3).
export const num = (v: number) => minus(Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(Number(v.toFixed(2))));
// "√0.5", "√6": the radicand as written.
export const surd = (s: number) => `√${s}`;
// The two roots written exactly: "1" and "3", or "2 − √0.5" and "2 + √0.5".
export function exact(k: number) {
  const r = roots(k);
  if (!r) return null;
  if (r.whole) return [num(r.lo), num(r.hi)] as const;
  return [`2 − ${surd(r.radicand)}`, `2 + ${surd(r.radicand)}`] as const;
}

export type Solution =
  | { kind: 'between'; lo: string; hi: string; closed: boolean }
  | { kind: 'outside'; lo: string; hi: string; closed: boolean }
  | { kind: 'allBut2' } | { kind: 'all' } | { kind: 'none' } | { kind: 'only2' };

export function solve(k: number, op: Op): Solution {
  const r = roots(k), e = exact(k);
  const closed = op === '>=' || op === '<=';
  if (!r || !e) return op === '>' || op === '>=' ? { kind: 'all' } : { kind: 'none' };
  if (r.double) return op === '>' ? { kind: 'allBut2' } : op === '>=' ? { kind: 'all' } : op === '<' ? { kind: 'none' } : { kind: 'only2' };
  return op === '>' || op === '>=' ? { kind: 'outside', lo: e[0], hi: e[1], closed } : { kind: 'between', lo: e[0], hi: e[1], closed };
}
