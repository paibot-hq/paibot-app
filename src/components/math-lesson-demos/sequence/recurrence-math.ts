// The numbers behind sequence/recurrence's steps demo (./recurrence.tsx), tested in tests/unit/math-demos-g3.test.mjs.

export interface Rec { key: 'fish' | 'away' | 'swing'; p: number; q: number; a1: number; y: readonly [number, number]; step: number }
export const RECS: readonly Rec[] = [
  { key: 'fish', p: 0.8, q: 200, a1: 600, y: [550, 1050], step: 50 },
  { key: 'away', p: 2, q: -3, a1: 5, y: [0, 140], step: 10 },
  { key: 'swing', p: -0.5, q: 3, a1: 8, y: [-2, 9], step: 1 },
];

// The value that the rule leaves unchanged: α = pα + q, α = q/(1 − p).
export const alpha = (p: number, q: number) => Math.round((q / (1 - p)) * 1e10) / 1e10; // 1000, not 1000.0000000000002

// a(1), …, a(n) of a(n+1) = p·a(n) + q, each rounded to 10 decimals so that 795.2 does not read 795.2000000001.
export function terms(p: number, q: number, a1: number, n: number): number[] {
  const out = [a1];
  while (out.length < n) out.push(Math.round((p * out[out.length - 1] + q) * 1e10) / 1e10);
  return out;
}

// (a(n) − α) ÷ (a(n−1) − α), or null when a(n−1) = α.
export const ratio = (prev: number, cur: number, al: number) => (Math.abs(prev - al) < 1e-9 ? null : (cur - al) / (prev - al));
