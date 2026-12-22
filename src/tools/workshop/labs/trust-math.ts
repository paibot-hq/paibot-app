import { ROOMS, type Room } from './rent-math.ts';

// 課題8「結果を信じていいか」's data and sums.

// Lesson 1: a hundred mails, five of them spam, and what three filters do with them.
export interface Filter { name: string; caught: number; wrongly: number }
export const MAILS = 100, SPAM = 5;
export const FILTERS: readonly Filter[] = [
  { name: '何でも「普通」と答えるAI', caught: 0, wrongly: 0 },
  { name: 'スパムを探すAI', caught: 4, wrongly: 6 },
];
export const accuracy = ({ caught, wrongly }: Filter) => (caught + MAILS - SPAM - wrongly) / MAILS;
export const recall = ({ caught }: Filter) => caught / SPAM;
export const precision = ({ caught, wrongly }: Filter) => (caught + wrongly === 0 ? null : caught / (caught + wrongly));

// Lesson 2: curves of degree 1 to 7 through 課題1's eight rooms, measured on eight rooms they never saw.
export const NEW_ROOMS: readonly Room[] = [
  { area: 20, rent: 6.4 }, { area: 23, rent: 6.2 }, { area: 28, rent: 7.9 }, { area: 32, rent: 8.0 },
  { area: 37, rent: 9.8 }, { area: 42, rent: 10.1 }, { area: 48, rent: 11.9 }, { area: 50, rent: 11.8 },
];
const scaled = (area: number) => (area - 35) / 17;
// Least squares by Gram-Schmidt on the powers of the (scaled) area: returns the curve as a function of the area.
export function fit(degree: number, rooms: readonly Room[] = ROOMS) {
  const basis: { coefficients: number[] }[] = [];
  const value = (c: readonly number[], x: number) => c.reduceRight((sum, v) => sum * x + v, 0);
  const xs = rooms.map(r => scaled(r.area));
  const inner = (a: readonly number[], b: readonly number[]) => xs.reduce((sum, x) => sum + value(a, x) * value(b, x), 0);
  for (let d = 0; d <= degree; d++) {
    let c: number[] = Array.from({ length: degree + 1 }, (_, i) => (i === d ? 1 : 0));
    for (let pass = 0; pass < 2; pass++) for (const { coefficients } of basis) { const k = inner(c, coefficients); c = c.map((v, i) => v - k * coefficients[i]); }
    const size = Math.sqrt(inner(c, c));
    basis.push({ coefficients: c.map(v => v / size) });
  }
  const total = Array<number>(degree + 1).fill(0);
  for (const { coefficients } of basis) { const k = rooms.reduce((sum, r, i) => sum + r.rent * value(coefficients, xs[i]), 0); coefficients.forEach((v, i) => { total[i] += k * v; }); }
  return (area: number) => value(total, scaled(area));
}
export const errorOn = (curve: (area: number) => number, rooms: readonly Room[]) => rooms.reduce((sum, r) => sum + (r.rent - curve(r.area)) ** 2, 0) / rooms.length;

// Lesson 3: the score of an AI that is right 90% of the time, on tests of n questions.
export const TRUE_RATE = 0.9;
export const standardError = (p: number, n: number) => Math.sqrt(p * (1 - p) / n);
// A repeatable source of random numbers (mulberry32), so that a test can check what the demos show.
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const takeTest = (n: number, random: () => number, rate = TRUE_RATE) => { let right = 0; for (let i = 0; i < n; i++) if (random() < rate) right++; return right / n; };

// Lesson 4: two buttons, how many of the people who saw each one bought.
export interface Trial { people: number; a: number; b: number }
export const TRIALS: readonly (Trial & { name: string })[] = [
  { name: '100人ずつ', people: 100, a: 10, b: 16 }, { name: '1000人ずつ', people: 1000, a: 100, b: 160 },
];
export const difference = ({ people, a, b }: Trial) => (b - a) / people;
// If the button made no difference: deal the same buyers at random to the two halves, and take the difference again.
export function shuffled({ people, a, b }: Trial, random: () => number) {
  let buyers = a + b, left = 2 * people, inA = 0;
  for (let i = 0; i < people; i++, left--) if (random() * left < buyers) { inA++; buyers--; }
  return (a + b - 2 * inA) / people;
}
// The chance, exactly, that dealing at random gives a difference at least as large, either way (Fisher's exact test's sum).
export function pValue({ people, a, b }: Trial) {
  const lf = [0];
  for (let i = 1; i <= 2 * people; i++) lf.push(lf[i - 1] + Math.log(i));
  const choose = (n: number, k: number) => lf[n] - lf[k] - lf[n - k];
  let p = 0;
  for (let k = Math.max(0, a + b - people); k <= Math.min(people, a + b); k++) if (Math.abs(a + b - 2 * k) >= Math.abs(b - a)) p += Math.exp(choose(people, k) + choose(people, a + b - k) - choose(2 * people, a + b));
  return p;
}
