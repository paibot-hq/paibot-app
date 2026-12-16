// The numbers behind derivative/transcendental's slope-trace demo (./transcendental.tsx): P at x = x(k) on sin, cos, eˣ or
// log, and the slopes it has collected (tests: tests/unit/math-demos-g4.test.mjs).

export interface TraceCurve {
  key: 'sin' | 'cos' | 'exp' | 'log';
  label: string; answer: string; // f and the curve its slopes make
  f: (x: number) => number; df: (x: number) => number;
  kMin: number; kMax: number; k0: number;
  x: (k: number) => number;
  trig: boolean; // x written as a fraction of π
  yTop: [number, number]; yBottom: [number, number];
}

const piStep = (k: number) => k * Math.PI / 24;
const twentieth = (k: number) => k / 20;

export const CURVES: readonly TraceCurve[] = [
  { key: 'sin', label: 'sin x', answer: 'cos x', f: Math.sin, df: Math.cos, kMin: 0, kMax: 48, k0: 4, x: piStep, trig: true, yTop: [-1.5, 1.5], yBottom: [-1.5, 1.5] },
  { key: 'cos', label: 'cos x', answer: '−sin x', f: Math.cos, df: x => -Math.sin(x), kMin: 0, kMax: 48, k0: 4, x: piStep, trig: true, yTop: [-1.5, 1.5], yBottom: [-1.5, 1.5] },
  { key: 'exp', label: 'eˣ', answer: 'eˣ', f: Math.exp, df: Math.exp, kMin: -40, kMax: 40, k0: 10, x: twentieth, trig: false, yTop: [-0.5, 8], yBottom: [-0.5, 8] },
  { key: 'log', label: 'log x', answer: '1/x', f: Math.log, df: x => 1 / x, kMin: 4, kMax: 100, k0: 30, x: twentieth, trig: false, yTop: [-2, 2], yBottom: [0, 5.5] },
];

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

// kπ/24 in lowest terms: "0", "π", "π/6", "5π/6", "3π/2", "2π".
export function piText(k: number): string {
  if (k === 0) return '0';
  const d = gcd(k, 24), num = k / d, den = 24 / d;
  const top = num === 1 ? 'π' : `${num}π`;
  return den === 1 ? top : `${top}/${den}`;
}

// The ks from one to another, both included (so that a scrub or a jump leaves no gap among the collected slopes).
export function between(from: number, to: number): number[] {
  const step = to >= from ? 1 : -1, out: number[] = [];
  for (let k = from; k !== to + step; k += step) out.push(k);
  return out;
}
