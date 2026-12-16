// The values behind trig/values' unit-circle demo (./values.tsx), tested in tests/unit/math-demos-g3.test.mjs. The angle
// is θ = k·π/12 (k an integer, −24…48).

import { MINUS, dec, round } from '../linear-function/kit/format.ts';

// |cos|, |sin|, |tan| at the reference angles 0, π/6, π/4, π/3, π/2 (k = 0, 2, 3, 4, 6), as text.
const EXACT: Record<number, [string, string, string | null]> = {
  0: ['1', '0', '0'],
  2: ['√3/2', '1/2', '√3/3'],
  3: ['√2/2', '√2/2', '1'],
  4: ['1/2', '√3/2', '√3'],
  6: ['0', '1', null],
};

export interface TrigText { cos: string; sin: string; tan: string | null; exact: boolean } // tan null: not defined

// cos θ, sin θ and tan θ: exact (with √) at multiples of π/6 and π/4, else to three decimals.
export function trigText(k: number): TrigText {
  const th = k * Math.PI / 12, c = Math.cos(th), s = Math.sin(th);
  const m = ((k % 12) + 12) % 12, ref = m > 6 ? 12 - m : m; // the reference angle, in twelfths of π
  const undefinedTan = ((k % 12) + 12) % 12 === 6;
  const e = EXACT[ref];
  if (!e) {
    return { cos: dec(round(c, 3), 3), sin: dec(round(s, 3), 3), tan: undefinedTan ? null : dec(round(s / c, 3), 3), exact: false };
  }
  const sign = (v: number, text: string) => (text === '0' || Math.abs(v) < 1e-12 ? '0' : v < 0 ? MINUS + text : text);
  return { cos: sign(c, e[0]), sin: sign(s, e[1]), tan: undefinedTan || e[2] === null ? null : sign(s / c, e[2]), exact: true };
}

// The quadrant (1…4), or the half-axis P is on: 'x+', 'y+', 'x-', 'y-'.
export function quadrant(k: number): 1 | 2 | 3 | 4 | 'x+' | 'y+' | 'x-' | 'y-' {
  const m = ((k % 24) + 24) % 24;
  if (m === 0) return 'x+';
  if (m === 6) return 'y+';
  if (m === 12) return 'x-';
  if (m === 18) return 'y-';
  return m < 6 ? 1 : m < 12 ? 2 : m < 18 ? 3 : 4;
}

// The k a drag gives: the direction `a` (atan2) taken as the turn nearest the previous angle, so that dragging round and
// round keeps counting; held inside −24…48 (−2π…4π).
export function dragK(old: number, a: number): number {
  const base = a * 12 / Math.PI; // −12…12
  const turns = Math.round((old - base) / 24);
  return Math.min(48, Math.max(-24, Math.round(base + 24 * turns)));
}
