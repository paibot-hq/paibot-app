// The numbers behind limit/sequence's geometric demo (./sequence.tsx): the geometric sequence rⁿ with r = k/20, the
// boundaries judged on the integer k (tests: tests/unit/math-demos-g4.test.mjs).

export const K_MIN = -30, K_MAX = 30; // r from −1.5 to 1.5 in steps of 0.05
export const N_MAX = 20;
export const Y_LIMIT = 3; // the figure shows −3 ≤ rⁿ ≤ 3

export const ratio = (k: number) => k / 20;

// rⁿ for n = 1 … 20.
export function terms(k: number): number[] {
  const r = ratio(k);
  return Array.from({ length: N_MAX }, (_, i) => r ** (i + 1));
}

// The first n whose term leaves the figure (|rⁿ| > 3), or null. Once out, every later term is out too (|r| > 1 then).
export function firstOut(k: number): number | null {
  const at = terms(k).findIndex(v => Math.abs(v) > Y_LIMIT);
  return at < 0 ? null : at + 1;
}

export type Destination = 'zero-all' | 'zero' | 'one' | 'infinity' | 'oscillate-pm1' | 'oscillate';

export function destination(k: number): Destination {
  if (k === 0) return 'zero-all';
  if (Math.abs(k) < 20) return 'zero';
  if (k === 20) return 'one';
  if (k > 20) return 'infinity';
  return k === -20 ? 'oscillate-pm1' : 'oscillate';
}

// r²⁰ as the readout writes it: four decimals, or "a×10^b" (a with two decimals) once |r²⁰| ≥ 10000.
export function powText(v: number): { plain: string } | { mantissa: string; exponent: number } {
  if (Math.abs(v) < 10000) return { plain: (Math.abs(v) < 5e-5 ? 0 : v).toFixed(4).replace('-', '−') };
  const exponent = Math.floor(Math.log10(Math.abs(v)));
  const mantissa = v / 10 ** exponent;
  if (Math.abs(Number(mantissa.toFixed(2))) >= 10) return { mantissa: (mantissa / 10).toFixed(2).replace('-', '−'), exponent: exponent + 1 };
  return { mantissa: mantissa.toFixed(2).replace('-', '−'), exponent };
}
