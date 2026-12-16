// Where the G3 demos' labels go (./plane.tsx, Label and the axes' numbers): pure functions, tested in
// tests/unit/math-demos-g3.test.mjs.

// The width of a text in px, estimated a little generously: a CJK or full-width character is about one em, others about
// 0.6 em.
export function strWidth(text: string, size: number): number {
  let n = 0;
  for (const ch of text) n += /[\u2E80-\uFFEF]/.test(ch) ? 1 : 0.6;
  return n * size;
}

export type Anchor = 'start' | 'middle' | 'end';

// Where a label of width `tw` (baseline at y, `size` px) goes so that it stays inside a box of `w` × `h`: when it hangs
// off a point (px, py) and would leave the frame, it flips to the point's other side; then it is held 2px inside the edges.
export function placeLabel({ x, y, anchor, size, tw, px, py }: {
  x: number; y: number; anchor: Anchor; size: number; tw: number; px?: number; py?: number;
}, { w, h }: { w: number; h: number }): { x: number; y: number; anchor: Anchor } {
  const m = 2, left = (xx: number, a: Anchor) => (a === 'start' ? xx : a === 'end' ? xx - tw : xx - tw / 2);
  if (px !== undefined) {
    if (anchor === 'start' && x + tw > w - m) { x = 2 * px - x; anchor = 'end'; } else if (anchor === 'end' && x - tw < m) { x = 2 * px - x; anchor = 'start'; }
  }
  const l = left(x, anchor);
  if (l < m) x += m - l; else if (l + tw > w - m) x -= l + tw - (w - m);
  // The text runs from about 0.8 em above the baseline to 0.25 em below it.
  if (py !== undefined && (y - 0.8 * size < m || y + 0.25 * size > h - m)) y = 2 * py - y + 0.75 * size;
  y = Math.min(h - m - 0.25 * size, Math.max(m + 0.8 * size, y));
  return { x, y, anchor };
}
