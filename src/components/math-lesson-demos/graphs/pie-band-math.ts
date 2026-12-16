// graphs/pie-band's band-pie demo: four counts as one bar of percentages and a pie, the others in order of size and
// "other" last, percentages rounded half up and, when they do not add up to 100, the largest one adjusted.

export const START = [19, 14, 11, 6];
export const PRESETS = { over: [14, 10, 8, 3], three: [10, 10, 10, 0] } as const;
export const MAX = 60;
export const OTHER = 3; // the index of "other"

// The drawing order: items 0–2 by count (largest first, ties in their own order), then "other"; empty items left out.
export function order(counts: readonly number[]) {
  const main = [0, 1, 2].sort((i, j) => counts[j] - counts[i] || i - j);
  return [...main, OTHER].filter(i => counts[i] > 0);
}

// Percentages rounded half up (integer arithmetic), their sum, and the adjusted ones (the largest item, the first in the
// drawing order among equals, takes the whole difference).
export function percents(counts: readonly number[]) {
  const total = counts.reduce((s, x) => s + x, 0);
  const shown = counts.map(c => Math.floor((200 * c + total) / (2 * total)));
  const sum = shown.reduce((s, x) => s + x, 0);
  const adjusted = [...shown];
  let fixed: number | null = null;
  if (sum !== 100) {
    const ord = order(counts);
    fixed = ord.reduce((best, i) => (counts[i] > counts[best] ? i : best), ord[0]);
    adjusted[fixed] += 100 - sum;
  }
  return { total, shown, sum, adjusted, fixed };
}
