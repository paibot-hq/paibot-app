// quartiles/quartiles's halves demos: quartiles the junior-high way (the medians of the lower and upper halves, the median
// itself left out of both when the count is odd), and the points the demo adds and removes.

export const LO = 0, HI = 50, MIN_COUNT = 5, MAX_COUNT = 12;
export const START = [12, 15, 16, 18, 19, 21, 22, 24, 25, 28, 31];
export const PRESETS = {
  even: [5, 9, 12, 16, 20, 27, 31, 40],
  odd: [3, 8, 14, 18, 22, 25, 30, 35, 44],
  far: [12, 15, 16, 18, 19, 21, 22, 24, 25, 28, 50],
  middle: [5, 9, 17, 18, 18, 19, 31, 40],
} as const;

export function median(sorted: readonly number[]) {
  const m = sorted.length >> 1;
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}

export function quartiles(values: readonly number[]) {
  const s = [...values].sort((a, b) => a - b), n = s.length, h = n >> 1;
  const lower = s.slice(0, h), upper = s.slice(n - h);
  return { sorted: s, lower, upper, odd: n % 2 === 1, q1: median(lower), q2: median(s), q3: median(upper), min: s[0], max: s[n - 1] };
}

// The value a new point goes to: the free value nearest 25 (the smaller one on a tie).
export function freeSpot(values: readonly number[]) {
  for (let d = 0; d <= 25; d++) for (const v of [25 - d, 25 + d]) if (v >= LO && v <= HI && !values.includes(v)) return v;
  return 25;
}

// "16", "10.5".
export const num = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// The point whose centre is nearest to (x, y), if one is within `reach` (the grips overlap, so the one under the finger is
// not simply the one drawn last).
export function nearest(points: readonly { id: number; x: number; y: number }[], x: number, y: number, reach: number) {
  let best: number | null = null, bestD = reach;
  for (const p of points) { const d = Math.hypot(p.x - x, p.y - y); if (d <= bestD) { bestD = d; best = p.id; } }
  return best;
}
