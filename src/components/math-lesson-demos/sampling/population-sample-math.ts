// sampling's bead-box demos: a box of 1000 beads, n drawn at random without replacement (or from the top, unmixed),
// the estimate each draw gives, and the bins the estimates pile up in.

export const TOTAL = 1000, COLS = 40, ROWS = 25;
export type Rng = () => number;

// A shuffled box with `red` red beads, or (unmixed) the red ones first, row by row from the top.
export function box(red: number, mixed: boolean, rng: Rng = Math.random) {
  const beads = Array.from({ length: TOTAL }, (_, i) => i < red);
  if (mixed) for (let i = TOTAL - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [beads[i], beads[j]] = [beads[j], beads[i]]; }
  return beads;
}

// n distinct positions, at random (partial Fisher–Yates) or the first n.
export function draw(n: number, mixed: boolean, rng: Rng = Math.random) {
  if (!mixed) return Array.from({ length: n }, (_, i) => i);
  const idx = Array.from({ length: TOTAL }, (_, i) => i);
  for (let i = 0; i < n; i++) { const j = i + Math.floor(rng() * (TOTAL - i)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx.slice(0, n);
}

// The proportion's estimate of the reds in the box, and the count's estimate of the whole box (null when no red came).
export const redEstimate = (red: number, n: number) => (TOTAL * red) / n;
export const totalEstimate = (markedInBox: number, n: number, red: number) => (red === 0 ? null : Math.round((markedInBox * n) / red));

// The bin of an estimate: bins `width` wide centred on multiples of `width`, a value on a boundary in the upper one;
// `last` is the index of an overflow bin for anything past the last centre's bin.
export function bin(v: number, width: number, last: number) {
  const i = Math.floor((v + width / 2) / width);
  return Math.min(i, last);
}

// A seeded generator for tests (mulberry32).
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
