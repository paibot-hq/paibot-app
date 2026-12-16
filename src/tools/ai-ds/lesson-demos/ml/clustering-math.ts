// The numbers behind ml/clustering's kmeans-steps demo (./clustering.tsx), apart so that the tests can check them
// (../../clustering-demo.test.mjs). k-means with k = 3, one step at a time: "assign" (each point to its nearest centroid, a tie
// to the lower number) and "update" (each centroid to the mean of its points; a centroid with no point stays where it is).

export type Pt = readonly [number, number];
export const K = 3;

export const POINTS: readonly Pt[] = [
  [1, 1], [1.5, 2], [2, 1.2], [2.2, 2.1], [6, 1], [6.5, 1.8], [7, 1.1], [7.2, 2], [4, 6], [4.5, 7], [5, 6.2], [3.8, 6.8],
];
export const INIT1: readonly Pt[] = [[2, 6], [3, 3], [8, 4.5]];
export const INIT2: readonly Pt[] = [[1, 1.5], [1.5, 1.5], [6, 5]];
export const BEST_SSE = 4.958; // where 初期値1 ends (the best there is for these points), to 3 decimals

const TIE = 1e-9;
const d2 = (p: Pt, c: Pt) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2;

export function assign(points: readonly Pt[], centroids: readonly Pt[]) {
  return points.map(p => {
    let best = 0;
    for (let k = 1; k < centroids.length; k++) if (d2(p, centroids[k]) < d2(p, centroids[best]) - TIE) best = k;
    return best;
  });
}

export function update(points: readonly Pt[], assignment: readonly number[], centroids: readonly Pt[]): Pt[] {
  return centroids.map((c, k) => {
    const mine = points.filter((_, i) => assignment[i] === k);
    if (!mine.length) return c;
    return [mine.reduce((s, p) => s + p[0], 0) / mine.length, mine.reduce((s, p) => s + p[1], 0) / mine.length];
  });
}

export const sse = (points: readonly Pt[], assignment: readonly number[], centroids: readonly Pt[]) =>
  points.reduce((s, p, i) => s + d2(p, centroids[assignment[i]]), 0);

// The clusters no point is assigned to.
export const emptyClusters = (assignment: readonly number[] | null, k = K) =>
  assignment ? Array.from({ length: k }, (_, c) => c).filter(c => !assignment.includes(c)) : [];

export interface KState {
  centroids: Pt[];
  assignment: number[] | null; // null: not assigned yet (grey)
  next: 'assign' | 'update';
  history: { kind: 'assign' | 'update'; sse: number }[];
  converged: boolean;
}

export const start = (centroids: readonly Pt[]): KState => ({ centroids: centroids.map(c => [c[0], c[1]] as Pt), assignment: null, next: 'assign', history: [], converged: false });

// One step: an assignment that changes nothing means it has converged (no new point on the SSE line).
export function step(s: KState, points: readonly Pt[] = POINTS): KState {
  if (s.converged) return s;
  if (s.next === 'assign') {
    const a = assign(points, s.centroids);
    if (s.assignment && a.every((x, i) => x === s.assignment![i])) return { ...s, converged: true };
    return { ...s, assignment: a, next: 'update', history: [...s.history, { kind: 'assign', sse: sse(points, a, s.centroids) }] };
  }
  const a = s.assignment!;
  const c = update(points, a, s.centroids);
  return { ...s, centroids: c, next: 'assign', history: [...s.history, { kind: 'update', sse: sse(points, a, c) }] };
}

export function runToEnd(s: KState, points: readonly Pt[] = POINTS, limit = 200) {
  let t = s;
  for (let i = 0; i < limit && !t.converged; i++) t = step(t, points);
  return t;
}

// A small seeded generator (mulberry32): the same seed gives the same numbers on the server and in every browser.
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Three different data points as the first centroids.
export function randomInit(seed: number, points: readonly Pt[] = POINTS, k = K): Pt[] {
  const rand = mulberry32(seed), picked: number[] = [];
  while (picked.length < Math.min(k, points.length)) {
    const i = Math.floor(rand() * points.length);
    if (!picked.includes(i)) picked.push(i);
  }
  return picked.map(i => [points[i][0], points[i][1]] as Pt);
}
