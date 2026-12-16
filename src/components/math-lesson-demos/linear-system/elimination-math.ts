// Exact row operations behind linear-system/elimination's lines demo (./elimination.tsx), tested in
// tests/unit/math-demos-g3.test.mjs. Entries are fractions [numerator, denominator] in lowest terms, denominator > 0.

import { frac, gcd } from '../linear-function/kit/format.ts';

export type Q = readonly [number, number];
export type Row = readonly [Q, Q, Q]; // a x + b y = c
export type Aug = readonly [Row, Row];
export type Op =
  | { kind: 'swap' }
  | { kind: 'scale'; row: 0 | 1; k: Q } // row ← k · row
  | { kind: 'add'; row: 0 | 1; c: Q }; // row ← row + c · other row

const q = (n: number, d = 1): Q => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d) || 1; return [n / g, d / g]; };
const mul = (x: Q, y: Q) => q(x[0] * y[0], x[1] * y[1]);
const add = (x: Q, y: Q) => q(x[0] * y[1] + y[0] * x[1], x[1] * y[1]);
export const qText = (x: Q) => frac(x[0], x[1]);
export const qNum = (x: Q) => x[0] / x[1];

// The lesson's system x + 2y = 1, 3x + y = 8, solved by (3, −1).
export const START: Aug = [[q(1), q(2), q(1)], [q(3), q(1), q(8)]];
export const K_CHOICES: readonly Q[] = [[-3, 1], [-2, 1], [-1, 1], [-1, 2], [-1, 3], [-1, 5], [1, 5], [1, 3], [1, 2], [2, 1], [3, 1]];
export const C_CHOICES: readonly Q[] = [[-3, 1], [-2, 1], [-1, 1], [-1, 2], [1, 2], [1, 1], [2, 1], [3, 1]];
// "掃き出しを1手ずつ": ② − 3×①, ② × (−1/5), ① − 2×②, ending at [1 0 | 3; 0 1 | −1].
export const WALK: readonly Op[] = [{ kind: 'add', row: 1, c: [-3, 1] }, { kind: 'scale', row: 1, k: [-1, 5] }, { kind: 'add', row: 0, c: [-2, 1] }];

export function apply(M: Aug, op: Op): Aug {
  if (op.kind === 'swap') return [M[1], M[0]];
  const r = op.row, other = M[1 - r];
  const next = (op.kind === 'scale' ? M[r].map(x => mul(x, op.k)) : M[r].map((x, j) => add(x, mul(op.c, other[j])))) as unknown as Row;
  return (r === 0 ? [next, M[1]] : [M[0], next]) as Aug;
}

// Whether a numerator or denominator has grown past 99 (the demo then refuses the operation).
export const tooBig = (M: Aug) => M.some(row => row.some(([n, d]) => Math.abs(n) > 99 || d > 99));
export const isRref = (M: Aug) => M[0][0][0] === 1 && M[0][1][0] === 0 && M[1][0][0] === 0 && M[1][1][0] === 1;
export const sameOp = (a: Op, b: Op) => JSON.stringify(a) === JSON.stringify(b);

// The operation written as the lesson writes it: "① ↔ ②", "② × (−1/5)", "② − 3×①", "① + (1/2)×②".
export function opText(op: Op): string {
  const name = (r: number) => (r === 0 ? '①' : '②');
  if (op.kind === 'swap') return '① ↔ ②';
  if (op.kind === 'scale') { const k = qText(op.k); return `${name(op.row)} × ${k.includes('/') || op.k[0] < 0 ? `(${k})` : k}`; }
  const a = qText([Math.abs(op.c[0]), op.c[1]]), coef = a === '1' ? '' : a.includes('/') ? `(${a})×` : `${a}×`;
  return `${name(op.row)} ${op.c[0] < 0 ? '−' : '+'} ${coef}${name(1 - op.row)}`;
}
