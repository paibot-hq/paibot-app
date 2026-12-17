// The numbers behind trig/synthesis' phasor demo (./synthesis.tsx), tested in tests/unit/math-demos-g3.test.mjs.
// a sin x + b cos x = R sin(x + α), R = √(a² + b²), cos α = a/R, sin α = b/R, −π < α ≤ π.

import { MINUS, dec, piOf } from '../linear-function/kit/format.ts';

// √n as k√m with m square-free: [k, m].
export function surd(n: number): [number, number] {
  let k = 1, m = Math.round(n);
  for (let d = 2; d * d <= m; d++) while (m % (d * d) === 0) { m /= d * d; k *= d; }
  return [k, m];
}

// R = √(a² + b²) in simplest form when a and b are multiples of 0.5 (or a = √3): "√2", "5", "3√2/2", "√13/2".
export function rText(a: number, b: number): string {
  const n = Math.round(4 * (a * a + b * b)); // R = √n / 2
  if (Math.abs(n - 4 * (a * a + b * b)) > 1e-6) return dec(Math.hypot(a, b));
  const [k, m] = surd(n);
  // R = k√m / 2
  const num = k % 2 === 0 ? k / 2 : k, den = k % 2 === 0 ? 1 : 2;
  const root = m === 1 ? '' : `√${m}`;
  const top = m === 1 ? `${num}` : num === 1 ? root : `${num}${root}`;
  return den === 1 ? top : `${top}/${den}`;
}

// α in (−π, π]: atan2(b, a), with −π read as π.
export function alpha(a: number, b: number): number {
  const t = Math.atan2(b, a);
  return t <= -Math.PI + 1e-12 ? Math.PI : t;
}

// α as text: "π/4", "−2π/3" on multiples of π/12, else degrees and radians: "53.13° (0.93 rad)".
export function alphaText(al: number): { text: string; special: boolean } {
  const p = piOf(al);
  if (p) return { text: p, special: true };
  return { text: `${dec(al * 180 / Math.PI, 2)}° (${dec(al, 2)} rad)`, special: false };
}

// The coefficient before "sin x"/"cos x": "", "−", "3 ", "√3 ", "−0.5 ".
export function coefText(c: number): string {
  const a = Math.abs(c);
  const body = Math.abs(a - 1) < 1e-12 ? '' : Math.abs(a - Math.sqrt(3)) < 1e-9 ? '√3 ' : `${dec(a)} `;
  return (c < 0 ? MINUS : '') + body;
}

// "sin x + cos x", "√3 sin x + cos x", "−3 sin x" (a and b not both 0).
export function sumText(a: number, b: number): string {
  let out = '';
  if (a !== 0) out = `${coefText(a)}sin x`;
  if (b !== 0) out += out ? ` ${b < 0 ? MINUS : '+'} ${coefText(Math.abs(b))}cos x` : `${coefText(b)}cos x`;
  return out;
}

// "√2 sin(x + π/4)", "2 sin(x − 2π/3)", "3 sin x", "5 sin(x + α)" (α not special).
export function combinedText(a: number, b: number): string {
  const R = rText(a, b), al = alpha(a, b), at = alphaText(al);
  const r = R === '1' ? '' : `${R} `;
  if (Math.abs(al) < 1e-12) return `${r}sin x`;
  if (!at.special) return `${r}sin(x + α)`;
  return `${r}sin(x ${al < 0 ? MINUS : '+'} ${at.text.replace(MINUS, '')})`;
}

// The x of the crests of R sin(x + α) in [lo, hi]: x = π/2 − α + 2nπ.
export function crests(al: number, lo = -Math.PI, hi = 2 * Math.PI): number[] {
  const out: number[] = [];
  for (let n = -3; n <= 3; n++) { const x = Math.PI / 2 - al + 2 * n * Math.PI; if (x >= lo - 1e-9 && x <= hi + 1e-9) out.push(x); }
  return out;
}
