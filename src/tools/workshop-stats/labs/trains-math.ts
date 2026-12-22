import { mean, normal, normalBelow, sd, seeded } from './random.ts';

// 課題2「どっちの電車が遅れにくい？」's data and sums, in minutes late. Made up: ten mornings of two lines, both 5 minutes late on
// average, with standard deviations of exactly 2 and 6.

export const LINES = [
  { name: 'A線', late: [2, 3, 3, 4, 5, 5, 6, 6, 7, 9] },
  { name: 'B線', late: [0, 0, 1, 1, 1, 3, 4, 10, 11, 19] },
] as const;
// The same days as they were noted down (lesson 1).
export const DIARY = [
  { a: 5, b: 1 }, { a: 3, b: 0 }, { a: 6, b: 19 }, { a: 4, b: 1 }, { a: 9, b: 3 },
  { a: 2, b: 0 }, { a: 5, b: 11 }, { a: 7, b: 1 }, { a: 3, b: 10 }, { a: 6, b: 4 },
] as const;

export const onTime = (late: readonly number[], margin: number) => late.filter(v => v <= margin).length;
export const within = (late: readonly number[], times: number) => {
  const m = mean(late), s = sd(late);
  return late.filter(v => Math.abs(v - m) <= times * s + 1e-9).length;
};
// How many standard deviations above the mean, and the same as a 偏差値.
export const standard = (x: number, late: readonly number[]) => (x - mean(late)) / sd(late);
export const hensachi = (z: number) => 50 + 10 * z;

// Two sets of distances from the mean with the same average distance (lesson 3).
export const STEADY = [-5, 5, -5, 5] as const;
export const JUMPY = [0, 0, -10, 10] as const;

// Days of a line that is late by the normal distribution with A線's mean and standard deviation (lesson 4).
export const bellDays = (days: number, seed = 10) => { const random = seeded(seed); return Array.from({ length: days }, () => normal(random, 5, 2)); };
export const share = (values: readonly number[], times: number) => values.filter(v => Math.abs(v - 5) <= 2 * times).length / values.length;
export const bellShare = (times: number) => 2 * normalBelow(times) - 1;
