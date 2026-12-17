// The numbers behind apps/image-recognition's demos (./image-recognition.tsx), apart so that the tests can check them
// (../../image-recognition-demo.test.mjs).

// vit-patches: an H×H image cut into P×P patches.
export const VIT_SIZES = [224, 384, 96] as const;
export const VIT_PATCHES = [8, 16, 32] as const;
export const VIT_TAP_MAX = 14; // more patches a side than this: the cells (about 21px at 14 on a phone) are too small to tap
export const VIT_FINE = 24; // more patches a side than this: the grid lines are drawn thin

export interface VitCounts {
  side: number; // H/P, patches a side
  n: number; // N = (H/P)^2
  values: number; // P·P·3 numbers in one patch (RGB)
  seq: number; // N + 1 with the class token
  weights: number; // (N + 1)^2 attention weights
  tappable: boolean;
}

export function vitCounts(h: number, p: number): VitCounts {
  const side = Math.floor(h / p);
  const n = side * side;
  return { side, n, values: p * p * 3, seq: n + 1, weights: (n + 1) * (n + 1), tappable: side <= VIT_TAP_MAX };
}

// The token number of the patch at (row, col), 0-based: counted from 1, left to right, row by row (the class token is 0).
export const vitToken = (row: number, col: number, side: number) => row * side + col + 1;

// swin-windows: an 8×8 grid of patches in M = 4 windows; shifted by floor(M/2) = 2, the windows are cut at 2 and 6.
export const SWIN_GRID = 8;
export const SWIN_M = 4;
export const SWIN_CUTS = {
  normal: [0, 4, 8],
  shifted: [0, 2, 6, 8],
} as const;
export type SwinMode = keyof typeof SWIN_CUTS;

// Which segment between the cuts i falls in.
function segment(cuts: readonly number[], i: number) {
  for (let k = 0; k < cuts.length - 1; k++) if (i >= cuts[k] && i < cuts[k + 1]) return k;
  return cuts.length - 2;
}

export interface SwinWindow { r0: number; r1: number; c0: number; c1: number; patches: number } // rows r0..r1−1, cols c0..c1−1

export function swinWindows(mode: SwinMode): SwinWindow[] {
  const cuts = SWIN_CUTS[mode], out: SwinWindow[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    for (let j = 0; j < cuts.length - 1; j++) {
      const r0 = cuts[i], r1 = cuts[i + 1], c0 = cuts[j], c1 = cuts[j + 1];
      out.push({ r0, r1, c0, c1, patches: (r1 - r0) * (c1 - c0) });
    }
  }
  return out;
}

// The window the patch (row, col) is in.
export function swinWindowOf(mode: SwinMode, row: number, col: number): SwinWindow {
  const cuts = SWIN_CUTS[mode], i = segment(cuts, row), j = segment(cuts, col);
  return { r0: cuts[i], r1: cuts[i + 1], c0: cuts[j], c1: cuts[j + 1], patches: (cuts[i + 1] - cuts[i]) * (cuts[j + 1] - cuts[j]) };
}

// The attention weights: over all 64 patches at once, and window by window (the sum of (patches in a window)^2).
export const swinGlobalWeights = () => (SWIN_GRID * SWIN_GRID) ** 2;
export const swinWindowWeights = (mode: SwinMode) => swinWindows(mode).reduce((sum, w) => sum + w.patches ** 2, 0);
