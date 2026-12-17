// data/average's level-bars demo: five cups of water (dL) and their mean, the evened-out height.

export const START = [4, 2, 7, 3, 4];
export const PRESETS = { zero: [6, 0, 5, 3, 1], one: [9, 2, 2, 1, 2] } as const;
export const total = (v: readonly number[]) => v.reduce((s, x) => s + x, 0);
export const mean = (v: readonly number[]) => total(v) / v.length;
// Five integers: the mean is a whole number of tenths, shown as it is (3, 3.2).
export const tenths = (x: number) => String(Math.round(x * 10) / 10);
