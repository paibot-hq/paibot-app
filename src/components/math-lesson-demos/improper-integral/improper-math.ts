// The numbers behind improper-integral/improper's stretch demo (./improper.tsx): the area under five functions as one end
// is stretched, b = 10^(k/100) (1 … 10000) or ε = 10^(−k/100) (1 … 0.0001), k = 0 … 400 (tests:
// tests/unit/math-demos-g4.test.mjs).

export interface Stretch {
  key: 'exp' | 'p32' | 'inv' | 'sqrt0' | 'inv0';
  label: string; // the integrand and its fixed end, the same in every language
  f: (x: number) => number;
  end: 'upper' | 'lower'; // which end moves: b to the right, or ε towards 0
  areaAt: (v: number) => number; // the area with the moving end at v (b or ε)
  area: (k: number) => number; // … at b = bOf(k) or ε = epsOf(k)
  limit: number | null; // null: diverges
  barMax: number; // the bar is full at this area
  view: { x: [number, number]; y: [number, number] };
}

export const K_MAX = 400;
export const bOf = (k: number) => 10 ** (k / 100);
export const epsOf = (k: number) => 10 ** (-k / 100);
// The k nearest to b (the slider's place for a preset b).
export const kOfB = (b: number) => Math.round(100 * Math.log10(b));
// The bs the lesson quotes (areas 0.632, 0.865, 0.993 for ①), given exactly as presets; the demo starts at b = 3.
export const PRESET_BS = [3, 6, 15] as const;
export const B0 = 3;
export const K0 = kOfB(B0);

const far = { x: [0, 16] as [number, number], y: [0, 1.1] as [number, number] };
const near = { x: [0, 1.2] as [number, number], y: [0, 10] as [number, number] };

type Make = (key: Stretch['key'], label: string, f: (x: number) => number, areaAt: (v: number) => number, limit: number | null,
  barMax: number, view: Stretch['view']) => Stretch;
const upper: Make = (key, label, f, areaAt, limit, barMax, view) => ({ key, label, f, end: 'upper', areaAt, area: k => areaAt(bOf(k)), limit, barMax, view });
const lower: Make = (key, label, f, areaAt, limit, barMax, view) => ({ key, label, f, end: 'lower', areaAt, area: k => areaAt(epsOf(k)), limit, barMax, view });

export const STRETCHES: readonly Stretch[] = [
  upper('exp', '(1/3)e^(−x/3)', x => Math.exp(-x / 3) / 3, b => 1 - Math.exp(-b / 3), 1, 2.5, { x: [0, 16], y: [0, 0.4] }),
  upper('p32', 'x^(−3/2)', x => x ** -1.5, b => 2 - 2 / Math.sqrt(b), 2, 2.5, far),
  upper('inv', '1/x', x => 1 / x, b => Math.log(b), null, 10, far),
  lower('sqrt0', 'x^(−1/2)', x => x ** -0.5, e => 2 - 2 * Math.sqrt(e), 2, 2.5, near),
  lower('inv0', '1/x', x => 1 / x, e => -Math.log(e), null, 10, near),
];

// The fixed end: 0 for (1/3)e^(−x/3), 1 for the others.
export const fixedEnd = (s: Stretch) => (s.key === 'exp' ? 0 : 1);

// The interval with the moving end at v: [0, b], [1, b] or [ε, 1]; `interval` for k.
export function intervalAt(s: Stretch, v: number): [number, number] {
  return s.end === 'upper' ? [fixedEnd(s), v] : [v, 1];
}
export const interval = (s: Stretch, k: number) => intervalAt(s, s.end === 'upper' ? bOf(k) : epsOf(k));

// The area to 4 decimals, but never the limit itself: an area within 0.00005 of it (which rounds to 1.0000 or 2.0000,
// and from b ≈ 110 on is 1 in floating point) is "0.9999…" / "1.9999…", its true first 4 decimals.
export function areaText(s: Stretch, area: number): string {
  if (s.limit !== null && s.limit - area < 5e-5) return `${(s.limit - 1e-4).toFixed(4)}…`;
  return (Math.abs(area) < 5e-5 ? 0 : area).toFixed(4);
}

// b or ε to three significant figures: 3.16, 31.6, 3160, 0.316, 0.000126.
export const endText = (v: number) => String(Number(v.toPrecision(3)));
