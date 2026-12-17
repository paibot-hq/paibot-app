// The numbers behind series/series's partial-sums demo (./series.tsx): the partial sums S₁ … S_N of four series (tests:
// tests/unit/math-demos-g4.test.mjs).

export interface Series {
  key: 'basel' | 'harmonic' | 'alternating' | 'geometric';
  label: string;
  term: (k: number) => number;
  sum: number | null; sumText: string | null; // null: diverges
  yMax: number;
}

export const SERIES: readonly Series[] = [
  { key: 'basel', label: 'Σ 1/k²', term: k => 1 / (k * k), sum: Math.PI ** 2 / 6, sumText: 'π²/6', yMax: 2 },
  { key: 'harmonic', label: 'Σ 1/k', term: k => 1 / k, sum: null, sumText: null, yMax: 6 },
  { key: 'alternating', label: 'Σ (−1)ᵏ⁺¹/k', term: k => (k % 2 ? 1 : -1) / k, sum: Math.LN2, sumText: 'log 2', yMax: 1.1 },
  { key: 'geometric', label: 'Σ 0.9ᵏ', term: k => 0.9 ** k, sum: 9, sumText: '9', yMax: 10 },
];

export const N_MAX = 100;

// S₁, …, S_N.
export function partialSums(series: Series, n: number): number[] {
  const out: number[] = [];
  let s = 0;
  for (let k = 1; k <= n; k++) { s += series.term(k); out.push(s); }
  return out;
}

// The numbered ticks of the n axis: all of 1 … N when N ≤ 10, else at most 10 evenly spread (1 and N included).
export function ticks(n: number): number[] {
  if (n <= 10) return Array.from({ length: n }, (_, i) => i + 1);
  const steps = [2, 5, 10, 20, 25, 50];
  const step = steps.find(s => Math.floor(n / s) + 1 <= 10) ?? 50;
  const out = [1];
  for (let v = step; v <= n; v += step) out.push(v);
  if (out[out.length - 1] !== n && n - out[out.length - 1] >= step / 2) out.push(n);
  return out.length > 10 ? out.slice(0, 10) : out;
}
