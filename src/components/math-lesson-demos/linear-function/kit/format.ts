// Number and formula text for the G3 math lesson demos (../../<unit>/<item>.tsx): pure functions, tested in
// tests/unit/math-demos-g3.test.mjs. Every minus sign is "−" (U+2212), and a value that rounds to zero never reads "−0".

export const MINUS = '−';

// x rounded to `d` decimals (half away from zero).
export function round(x: number, d = 2): number {
  const k = 10 ** d;
  const r = Math.round(Math.abs(x) * k + 1e-9) / k;
  return x < 0 ? -r : r;
}

// x with at most `d` decimals, trailing zeros dropped: dec(2.25) = "2.25", dec(2.5) = "2.5", dec(-3) = "−3".
export function dec(x: number, d = 2): string {
  const r = round(x, d);
  if (r === 0) return '0';
  let s = Math.abs(r).toFixed(d);
  if (s.includes('.')) s = s.replace(/\.?0+$/, '');
  return (r < 0 ? MINUS : '') + s;
}

// x with exactly `d` decimals: fixed(0.0195, 4) = "0.0195".
export function fixed(x: number, d = 2): string {
  const r = round(x, d);
  return (r < 0 ? MINUS : '') + Math.abs(r).toFixed(d);
}

// Whether x is shown exactly with `d` decimals.
export const exact = (x: number, d = 2) => Math.abs(x - round(x, d)) < 1e-9;

// "= 1.5" or "≈ 1.33" (`approx` is ≒ in the junior-high items' Japanese, ≈ otherwise).
export const eqText = (x: number, d: number, approx: string) => `${exact(x, d) ? '=' : approx} ${dec(x, d)}`;

export function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a;
}

// p/q in lowest terms, the sign in front: frac(6, -4) = "−3/2", frac(4, 2) = "2". q must not be 0.
export function frac(p: number, q: number): string {
  if (q < 0) { p = -p; q = -q; }
  const g = gcd(p, q) || 1;
  p /= g; q /= g;
  if (p === 0) return '0';
  return (p < 0 ? MINUS : '') + (q === 1 ? `${Math.abs(p)}` : `${Math.abs(p)}/${q}`);
}

// The fraction p/q (q ≤ maxDen) equal to x, or null: ratio(0.375) = [3, 8].
export function ratio(x: number, maxDen = 360): [number, number] | null {
  for (let q = 1; q <= maxDen; q++) {
    const p = Math.round(x * q);
    if (Math.abs(p / q - x) < 1e-9) return [p, q];
  }
  return null;
}

// x as a fraction when it is one with a small denominator, else decimals: fracOrDec(0.5) = "1/2", fracOrDec(√2) = "1.41".
export function fracOrDec(x: number, d = 2, maxDen = 99): string {
  const r = ratio(x, maxDen);
  return r ? frac(r[0], r[1]) : dec(x, d);
}

// kπ/n in lowest terms: piText(2, 3) = "2π/3", piText(-1, 6) = "−π/6", piText(4, 2) = "2π", piText(0, 5) = "0".
export function piText(k: number, n: number): string {
  if (n < 0) { k = -k; n = -n; }
  const g = gcd(k, n) || 1;
  k /= g; n /= g;
  if (k === 0) return '0';
  const sign = k < 0 ? MINUS : '';
  const top = Math.abs(k) === 1 ? 'π' : `${Math.abs(k)}π`;
  return sign + (n === 1 ? top : `${top}/${n}`);
}

// An angle in radians as a multiple of π/n when it is one ("π/3"), else null.
export function piOf(x: number, n = 12): string | null {
  const k = Math.round(x / (Math.PI / n));
  return Math.abs(k * Math.PI / n - x) < 1e-9 ? piText(k, n) : null;
}

// A sum of terms c·v written out: poly([[1, 'x²'], [-0.5, 'x'], [-3, '']]) = "x² − 0.5x − 3". Zero terms are left out,
// a coefficient ±1 is not written before a letter, and nothing at all reads "0". `abs` writes |c| (default: decimals).
export function poly(terms: readonly (readonly [number, string])[], abs: (a: number, hasVar: boolean) => string = a => dec(a, 2)): string {
  let out = '';
  for (const [c, v] of terms) {
    if (Math.abs(c) < 1e-12) continue;
    const a = Math.abs(c);
    const body = v && Math.abs(a - 1) < 1e-12 ? v : abs(a, Boolean(v)) + v;
    out += out ? (c < 0 ? ` ${MINUS} ` : ' + ') + body : (c < 0 ? MINUS : '') + body;
  }
  return out || '0';
}

// |c| as a fraction where it is one, put in parentheses before a letter: "(1/2)x²", "1/2".
export const fracAbs = (a: number, hasVar: boolean) => {
  const s = fracOrDec(a);
  return hasVar && s.includes('/') ? `(${s})` : s;
};

// A vector or a point: vec([1, -2]) = "(1, −2)".
export const vec = (v: readonly number[], d = 2) => `(${v.map(x => dec(x, d)).join(', ')})`;

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// x to the nearest multiple of `step` (counted from `from`), clean of float noise.
export const snap = (x: number, step: number, from = 0) => Number((from + Math.round((x - from) / step) * step).toFixed(6));
