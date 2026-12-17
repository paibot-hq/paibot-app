// The formulas behind trig/graph's wave demo (./graph.tsx), tested in tests/unit/math-demos-g3.test.mjs.
// y = A sin B(x − p) + q, with p = k·π/12 and B one of 1/3, 1/2, 1, 2, 3.

import { MINUS, dec, frac, piText } from '../linear-function/kit/format.ts';

export const BS = [1 / 3, 1 / 2, 1, 2, 3] as const;
// B as a fraction [numerator, denominator].
export const bFrac = (B: number): [number, number] => (B < 1 ? [1, Math.round(1 / B)] : [B, 1]);
export const bText = (B: number) => { const [n, d] = bFrac(B); return frac(n, d); };

// "Bx" for p = 0: "x", "2x", "x/3".
function bx(B: number) {
  const [n, d] = bFrac(B);
  return d === 1 ? (n === 1 ? 'x' : `${n}x`) : `x/${d}`;
}
// "(x − π/6)" for p = k π/12 (k ≠ 0).
const shifted = (k: number) => `(x ${k > 0 ? MINUS : '+'} ${piText(Math.abs(k), 12)})`;
const amp = (A: number) => (A === 1 ? '' : A === -1 ? MINUS : `${dec(A)} `);
const tail = (q: number) => (q === 0 ? '' : ` ${q > 0 ? '+' : MINUS} ${dec(Math.abs(q))}`);

// The factored form: "3 sin x", "sin 2(x − π/6)", "−0.5 sin(x + π/4) − 1", "y = 1" (A = 0).
export function waveText(A: number, B: number, k: number, q: number): string {
  if (A === 0) return `y = ${dec(q)}`;
  const [n, d] = bFrac(B);
  let inner: string;
  if (k === 0) inner = ` ${bx(B)}`;
  else if (B === 1) inner = shifted(k);
  else inner = ` ${d === 1 ? n : `(1/${d})`}${shifted(k)}`;
  return `y = ${amp(A)}sin${inner}${tail(q)}`;
}

// The same with the bracket opened, for B ≠ 1 and p ≠ 0: "y = sin(2x − π/3)"; null otherwise.
export function openText(A: number, B: number, k: number, q: number): string | null {
  if (A === 0 || B === 1 || k === 0) return null;
  const [n, d] = bFrac(B);
  const bp = piText(Math.abs(k) * n, 12 * d); // B·|p| in π
  return `y = ${amp(A)}sin(${bx(B)} ${k > 0 ? MINUS : '+'} ${bp})${tail(q)}`;
}

// The period 2π/B in π: "2π", "π", "2π/3", "6π".
export const periodText = (B: number) => { const [n, d] = bFrac(B); return piText(2 * d, n); };

// A crest of the reference wave A sin Bx (its greatest value |A|) such that it and the crest moved by p are both in
// [lo, hi]; the one nearest the middle of the window.
export function crestX(A: number, B: number, p: number, lo = -2 * Math.PI, hi = 2 * Math.PI): number | null {
  if (A === 0) return null;
  const period = 2 * Math.PI / B, first = (A > 0 ? Math.PI / 2 : 3 * Math.PI / 2) / B;
  let best: number | null = null;
  for (let n = -6; n <= 6; n++) {
    const x = first + n * period;
    if (x >= lo - 1e-9 && x <= hi + 1e-9 && x + p >= lo - 1e-9 && x + p <= hi + 1e-9 && (best === null || Math.abs(x + p / 2) < Math.abs(best + p / 2))) best = x;
  }
  return best;
}
