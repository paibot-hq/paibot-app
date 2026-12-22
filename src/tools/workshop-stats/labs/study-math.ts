import { mean, normal, sd, seeded } from './random.ts';

// 課題3「勉強時間と点数は関係ある？」's data and sums. The eight students, the bills and the summer are made up (the students'
// correlation is exactly 0.8); ANSCOMBE is Anscombe's quartet.

export type Point = readonly [number, number];
export interface Student { name: string; hours: number; score: number }
export const STUDENTS: readonly Student[] = ([
  ['A', 2, 60], ['B', 4, 52], ['C', 4, 54], ['D', 4, 48], ['E', 5, 59], ['F', 5, 55], ['G', 7, 73], ['H', 9, 79],
] as const).map(([name, hours, score]) => ({ name, hours, score }));
export const HOURS_SCORES: readonly Point[] = STUDENTS.map(s => [s.hours, s.score]);

export const xs = (points: readonly Point[]) => points.map(p => p[0]);
export const ys = (points: readonly Point[]) => points.map(p => p[1]);
export function covariance(points: readonly Point[]) {
  const mx = mean(xs(points)), my = mean(ys(points));
  return mean(points.map(([x, y]) => (x - mx) * (y - my)));
}
// 0 when either does not vary (the correlation is not defined then; the labs say so).
export function correlation(points: readonly Point[]) {
  const s = sd(xs(points)) * sd(ys(points));
  return s < 1e-12 ? 0 : covariance(points) / s;
}

// Forty points whose correlation is exactly r: a second series made uncorrelated with the first, then mixed in.
export function cloud(r: number, size = 40, seed = 11): Point[] {
  const random = seeded(seed);
  const standardise = (v: number[]) => { const m = mean(v), s = sd(v); return v.map(t => (t - m) / s); };
  const a = standardise(Array.from({ length: size }, () => normal(random)));
  const raw = standardise(Array.from({ length: size }, () => normal(random)));
  const overlap = mean(a.map((v, i) => v * raw[i]));
  const b = standardise(raw.map((v, i) => v - overlap * a[i]));
  return a.map((v, i) => [v, r * v + Math.sqrt(1 - r * r) * b[i]] as const);
}

// Five points with no correlation, and one more that wanders off (lesson 4).
export const SQUARE: readonly Point[] = [[1, 1], [1, 3], [3, 1], [3, 3], [2, 2]];
// Temperature (°C) and an electricity bill (thousand yen): lowest in between.
export const BILLS: readonly Point[] = [[0, 15], [5, 11], [10, 8], [15, 7], [20, 8], [25, 11], [30, 15]];

// F. J. Anscombe, "Graphs in Statistical Analysis", The American Statistician 27(1), 1973, pp. 17–21.
const X123 = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], X4 = [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8];
export const ANSCOMBE: readonly (readonly Point[])[] = [
  [X123, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]],
  [X123, [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74]],
  [X123, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]],
  [X4, [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89]],
].map(([x, y]) => x.map((v, i) => [v, y[i]] as const));

// Twelve summer days: ice creams sold and swimmers in trouble, by how hot it was. Within each kind of day they are unrelated.
export const SUMMER: readonly { kind: string; points: readonly Point[] }[] = [
  { kind: '涼しい日', points: [[10, 1], [10, 3], [20, 1], [20, 3]] },
  { kind: '暖かい日', points: [[25, 3], [25, 5], [35, 3], [35, 5]] },
  { kind: '暑い日', points: [[40, 6], [40, 8], [50, 6], [50, 8]] },
];
export const ALL_SUMMER = SUMMER.flatMap(day => day.points);
