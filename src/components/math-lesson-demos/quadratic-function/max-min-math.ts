// The numbers behind quadratic-function/max-min's window demo (./max-min.tsx), tested in tests/unit/math-demos-g3.test.mjs.
// y = a(x − p)² + q on the closed interval s ≤ x ≤ t.

export interface Fn {
  key: 'bed' | 'up' | 'down';
  a: number; p: number; q: number;
  view: { x: readonly [number, number]; y: readonly [number, number] };
  lim: readonly [number, number]; // where the band's ends may go
  band: readonly [number, number]; // the first band
}
export const FNS: Record<Fn['key'], Fn> = {
  bed: { key: 'bed', a: -1, p: 5, q: 25, view: { x: [-1, 11], y: [-3, 28] }, lim: [0.5, 9.5], band: [1, 3] }, // y = −x² + 10x
  up: { key: 'up', a: 1, p: 2, q: -3, view: { x: [-3, 7], y: [-6, 10] }, lim: [-1.5, 5.5], band: [-1, 1] }, // y = x² − 4x + 1
  down: { key: 'down', a: -1, p: 1, q: 4, view: { x: [-3, 7], y: [-6, 10] }, lim: [-2, 4], band: [-2, 0] }, // y = −x² + 2x + 3
};
// The bands of the ":cases" buttons: the axis left of the interval, inside it, right of it.
export const CASE_BANDS: Record<'up' | 'down', Record<Where, readonly [number, number]>> = {
  up: { left: [3, 4], in: [1, 4], right: [-1, 1] },
  down: { left: [2, 3], in: [0, 3], right: [-2, 0] },
};

export type Where = 'left' | 'in' | 'right'; // where the axis is: left of the interval, in it, right of it
export interface Extreme { xs: number[]; y: number } // the x where it is taken (two when both ends tie)
export interface Extremes { max: Extreme; min: Extreme; where: Where; mid: number }

export const value = (fn: Pick<Fn, 'a' | 'p' | 'q'>, x: number) => fn.a * (x - fn.p) ** 2 + fn.q;

export function extremes(fn: Pick<Fn, 'a' | 'p' | 'q'>, s: number, t: number): Extremes {
  const mid = (s + t) / 2;
  const where: Where = fn.p < s ? 'left' : fn.p > t ? 'right' : 'in';
  const ys = value(fn, s), yt = value(fn, t);
  // The end farther from the axis is the higher one when a > 0 (the lower when a < 0); both when they tie.
  const far: Extreme = Math.abs(ys - yt) < 1e-9 ? { xs: s === t ? [s] : [s, t], y: ys } : (ys > yt) === (fn.a > 0) ? { xs: [s], y: ys } : { xs: [t], y: yt };
  const near: Extreme = where === 'in' ? { xs: [fn.p], y: fn.q } : (ys < yt) === (fn.a > 0) ? { xs: [s], y: ys } : { xs: [t], y: yt };
  return fn.a > 0 ? { max: far, min: near, where, mid } : { max: near, min: far, where, mid };
}

// The band moved so that it keeps its width and stays inside the limits.
export function slide(lim: readonly [number, number], s: number, width: number): [number, number] {
  const s1 = Math.min(Math.max(s, lim[0]), lim[1] - width);
  return [s1, s1 + width];
}
