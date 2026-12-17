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

// Labels under the band, placed from the right: each on the first row (and, on that row, the first of: starting at its
// leader line, centred on it, ending at it, kept inside 0..width) where its box overlaps no box on that row, its leader
// line (down from the band at `cx`) crosses no box on a higher row, and no leader already drawn to a lower row crosses
// its box. Returns each label's row, x and text anchor, in the order given.
export type Anchor = 'start' | 'middle' | 'end';
export function bandRows(labels: readonly { cx: number; w: number }[], width: number, rows = 6) {
  const placed: { row: number; left: number; right: number; cx: number }[] = [];
  const out: { row: number; x: number; anchor: Anchor }[] = new Array(labels.length);
  const at = (cx: number, w: number, anchor: Anchor) => {
    const lo = anchor === 'start' ? 2 : anchor === 'end' ? w + 2 : w / 2 + 2;
    const hi = anchor === 'start' ? width - w - 2 : anchor === 'end' ? width - 2 : width - w / 2 - 2;
    const x = Math.min(Math.max(anchor === 'start' ? cx - 2 : anchor === 'end' ? cx + 2 : cx, lo), hi);
    const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { x, left: left - 3, right: left + w + 3 };
  };
  for (let k = labels.length - 1; k >= 0; k--) {
    const { cx, w } = labels[k];
    let best: { row: number; x: number; anchor: Anchor; left: number; right: number } | null = null;
    for (let row = 0; row < rows && !best; row++) {
      for (const anchor of ['start', 'middle', 'end'] as const) {
        const { x, left, right } = at(cx, w, anchor);
        const clash = placed.some(p =>
          (p.row === row && left < p.right && p.left < right) ||
          (p.row < row && p.left <= cx && cx <= p.right) ||
          (p.row > row && left <= p.cx && p.cx <= right));
        if (!clash) { best = { row, x, anchor, left, right }; break; }
      }
    }
    best ??= { row: rows - 1, ...at(cx, w, 'middle'), anchor: 'middle' };
    placed.push({ row: best.row, left: best.left, right: best.right, cx });
    out[k] = { row: best.row, x: best.x, anchor: best.anchor };
  }
  return out;
}

// Heights of labels on one side of the pie, pushed apart to at least `gap` (in their order top to bottom) and kept in
// lo..hi (the whole stack moved up when it runs past hi).
export function spread(ys: readonly number[], gap: number, lo: number, hi: number) {
  const idx = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  const out = [...ys];
  let prev = -Infinity;
  for (const i of idx) { out[i] = Math.max(out[i], lo, prev + gap); prev = out[i]; }
  const over = idx.length ? out[idx[idx.length - 1]] - hi : 0;
  if (over > 0) for (const i of idx) out[i] -= over;
  return out;
}
