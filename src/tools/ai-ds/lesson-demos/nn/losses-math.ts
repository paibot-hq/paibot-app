// The numbers behind nn/losses's triplet-plane demo (./losses.tsx), apart so that the tests can check them
// (../../losses-demo.test.mjs). Points on the plane, both coordinates within −2 to 2.

import type { Lang } from '../lang';

export type Pt = readonly [number, number];
export const LIM = 2;

export const clampPt = ([x, y]: Pt): [number, number] => [Math.max(-LIM, Math.min(LIM, x)), Math.max(-LIM, Math.min(LIM, y))];
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Triplet loss: max(0, d(a,p) − d(a,n) + m), or with squared distances max(0, ‖a−p‖² − ‖a−n‖² + m).
export function triplet(a: Pt, p: Pt, n: Pt, m: number, squared = false) {
  const dap = dist(a, p), dan = dist(a, n);
  const raw = squared ? dap * dap - dan * dan + m : dap - dan + m;
  const loss = raw > 1e-12 ? raw : 0; // n exactly on the circle is safe, rounding aside
  // n is safe (loss 0) outside this circle round a: d(a,p) + m, or √(d(a,p)² + m) with squared distances.
  const radius = squared ? Math.sqrt(dap * dap + m) : dap + m;
  return { dap, dan, loss, radius };
}

// A loss as shown: two decimals, but a positive loss that would read 0.00 gets three (0.003), or "0.0005 未満" below that,
// so that a red circle never sits beside "0.00".
const TINY: Record<Lang, string> = { ja: '0.0005 未満（正）', en: 'below 0.0005 (positive)', zh: '小于 0.0005（正值）' };
export function lossText(loss: number, lang: Lang = 'ja') {
  if (loss <= 0 || loss >= 0.005) return loss.toFixed(2).replace('-', '−');
  return loss >= 0.0005 ? loss.toFixed(3) : TINY[lang];
}

// Contrastive loss of one pair: ½·d² for the same class, ½·max(0, m − d)² for different classes.
export const contrastiveSame = (d: number) => 0.5 * d * d;
export const contrastiveDiff = (d: number, m: number) => 0.5 * Math.max(0, m - d) ** 2;
