// The numbers behind improper-integral/improper's stretch demo (./improper.tsx): the area under five functions as one end
// is stretched, b = 10^(k/100) (1 … 10000) or ε = 10^(−k/100) (1 … 0.0001), k = 0 … 400 (tests:
// tests/unit/math-demos-g4.test.mjs).

export interface Stretch {
  key: 'exp' | 'p32' | 'inv' | 'sqrt0' | 'inv0';
  label: string; // the integrand and its fixed end, the same in every language
  f: (x: number) => number;
  end: 'upper' | 'lower'; // which end moves: b to the right, or ε towards 0
  area: (k: number) => number;
  limit: number | null; // null: diverges
  barMax: number; // the bar is full at this area
  view: { x: [number, number]; y: [number, number] };
}

export const K_MAX = 400;
export const K0 = 50;
export const bOf = (k: number) => 10 ** (k / 100);
export const epsOf = (k: number) => 10 ** (-k / 100);

const far = { x: [0, 16] as [number, number], y: [0, 1.1] as [number, number] };
const near = { x: [0, 1.2] as [number, number], y: [0, 10] as [number, number] };

export const STRETCHES: readonly Stretch[] = [
  { key: 'exp', label: '(1/3)e^(−x/3)', f: x => Math.exp(-x / 3) / 3, end: 'upper', area: k => 1 - Math.exp(-bOf(k) / 3), limit: 1, barMax: 2.5, view: { x: [0, 16], y: [0, 0.4] } },
  { key: 'p32', label: 'x^(−3/2)', f: x => x ** -1.5, end: 'upper', area: k => 2 - 2 / Math.sqrt(bOf(k)), limit: 2, barMax: 2.5, view: far },
  { key: 'inv', label: '1/x', f: x => 1 / x, end: 'upper', area: k => Math.log(bOf(k)), limit: null, barMax: 10, view: far },
  { key: 'sqrt0', label: 'x^(−1/2)', f: x => x ** -0.5, end: 'lower', area: k => 2 - 2 * Math.sqrt(epsOf(k)), limit: 2, barMax: 2.5, view: near },
  { key: 'inv0', label: '1/x', f: x => 1 / x, end: 'lower', area: k => -Math.log(epsOf(k)), limit: null, barMax: 10, view: near },
];

// The fixed end: 0 for (1/3)e^(−x/3), 1 for the others.
export const fixedEnd = (s: Stretch) => (s.key === 'exp' ? 0 : 1);

// The interval for k: [0, b], [1, b] or [ε, 1].
export function interval(s: Stretch, k: number): [number, number] {
  return s.end === 'upper' ? [fixedEnd(s), bOf(k)] : [epsOf(k), 1];
}

// b or ε to three significant figures: 3.16, 31.6, 3160, 0.316, 0.000126.
export const endText = (v: number) => String(Number(v.toPrecision(3)));
