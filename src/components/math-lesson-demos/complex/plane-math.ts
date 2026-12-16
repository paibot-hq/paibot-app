// complex/plane's multiply demo: z × w on the complex plane, |zw| = |z||w| and arg zw = arg z + arg w (mod 2π).

export interface C { re: number; im: number }

export const mul = (z: C, w: C): C => ({ re: z.re * w.re - z.im * w.im, im: z.re * w.im + z.im * w.re });
export const abs = (z: C) => Math.hypot(z.re, z.im);
export const isZero = (z: C) => Math.abs(z.re) < 1e-12 && Math.abs(z.im) < 1e-12;

// The argument in (−π, π] (none for 0).
export function arg(z: C): number | null {
  if (isZero(z)) return null;
  const t = Math.atan2(z.im, z.re);
  return t <= -Math.PI ? Math.PI : t;
}

// An angle brought back into (−π, π] by adding or subtracting 2π; `turns` says how many 2π were added (−1, 0, 1).
export function wrap(t: number): { angle: number; turns: number } {
  if (t > Math.PI + 1e-12) return { angle: t - 2 * Math.PI, turns: -1 };
  if (t <= -Math.PI + 1e-12) return { angle: t + 2 * Math.PI, turns: 1 };
  return { angle: t, turns: 0 };
}

// The choices for w: i, −1, (√3 + i)/2, 2i, 1/2.
export const W_CHOICES: { key: string; label: string; w: C }[] = [
  { key: 'i', label: 'i', w: { re: 0, im: 1 } },
  { key: '-1', label: '−1', w: { re: -1, im: 0 } },
  { key: 'r3', label: '(√3 + i)/2', w: { re: Math.sqrt(3) / 2, im: 0.5 } },
  { key: '2i', label: '2i', w: { re: 0, im: 2 } },
  { key: 'half', label: '1/2', w: { re: 0.5, im: 0 } },
];

// A number to 2 decimal places, without "−0.00" or trailing zeros: 2, −1.5, 0.87.
export function short(x: number): string {
  const r = Math.round(x * 100) / 100;
  const s = (Math.abs(r) < 0.005 ? 0 : r).toFixed(2).replace(/\.?0+$/, '');
  return s.replace('-', '−');
}

// a + bi: "−1 + 2i", "2i", "−i", "0.87 + 0.5i", "0".
export function form(z: C): string {
  const re = short(z.re), im = short(z.im);
  const imPart = im === '0' ? '' : im === '1' ? 'i' : im === '−1' ? '−i' : `${im}i`;
  if (re === '0') return imPart || '0';
  if (!imPart) return re;
  return imPart.startsWith('−') ? `${re} − ${imPart.slice(1)}` : `${re} + ${imPart}`;
}

// z is moved in steps of 0.5 within −2..2 on both axes.
export const snap = (x: number) => Math.min(2, Math.max(-2, Math.round(x * 2) / 2));
