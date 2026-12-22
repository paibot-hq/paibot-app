// The numbers behind info/entropy's joint-table demo (./entropy.tsx) and info/mutual-information's venn-band
// (./mutual-information.tsx): a 2×2 joint distribution of binary X (rows) and Y (columns) made from P(X=1), P(Y=1 | X=0)
// and P(Y=1 | X=1). Bits (base 2), 0 log 0 = 0. Apart so that the tests can check them (../../entropy-demo.test.mjs).

import type { Lang } from '../lang';

export interface Joint { a: number; b0: number; b1: number } // P(X=1), P(Y=1 | X=0), P(Y=1 | X=1)

const unit = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));

// −Σ p log₂ p over the given probabilities (0 log 0 = 0).
export function entropy(ps: readonly number[]) {
  let s = 0;
  for (const p of ps) if (p > 0) s -= p * Math.log2(p);
  return Math.max(0, s);
}
export const h2 = (p: number) => entropy([unit(p), 1 - unit(p)]);

// p(x, y) as [[p(0,0), p(0,1)], [p(1,0), p(1,1)]].
export function table({ a, b0, b1 }: Joint): [[number, number], [number, number]] {
  const A = unit(a), B0 = unit(b0), B1 = unit(b1);
  return [[(1 - A) * (1 - B0), (1 - A) * B0], [A * (1 - B1), A * B1]];
}

export interface Entropies {
  px: [number, number]; py: [number, number];
  rowH: [number | null, number | null]; // H(Y | X = x), null when p(x) = 0 (not defined; weight 0)
  hx: number; hy: number; hxy: number; hyGx: number; hxGy: number; i: number;
}

export function entropies(j: Joint): Entropies {
  const t = table(j);
  const px: [number, number] = [t[0][0] + t[0][1], t[1][0] + t[1][1]];
  const py: [number, number] = [t[0][0] + t[1][0], t[0][1] + t[1][1]];
  const rowH: [number | null, number | null] = [px[0] > 0 ? h2(j.b0) : null, px[1] > 0 ? h2(j.b1) : null];
  const hx = entropy(px), hy = entropy(py), hxy = entropy(t.flat());
  const hyGx = px[0] * (rowH[0] ?? 0) + px[1] * (rowH[1] ?? 0);
  // H(X|Y) and I(X;Y) from the same numbers, never below 0 by rounding.
  const i = Math.max(0, hx + hy - hxy);
  return { px, py, rowH, hx, hy, hxy, hyGx, hxGy: Math.max(0, hxy - hy), i };
}

// The value a slider stands at (0.01 steps), as an integer 0…100.
export const hundredths = (x: number) => Math.round(unit(x) * 100);

// X and Y are independent exactly when P(Y=1 | X=0) = P(Y=1 | X=1) (compared at the sliders' 0.01 steps), or when X is
// certain (P(X=1) = 0 or 1).
export function independent(j: Joint) {
  const a = hundredths(j.a);
  return a === 0 || a === 100 || hundredths(j.b0) === hundredths(j.b1);
}

// I(X;Y) as shown: 0 when independent, 5 decimals when below 0.0005 ("0.00001 未満" below 0.000005, never 0.00000 for a
// dependent pair), else 3.
const BELOW: Record<Lang, string> = { ja: '0.00001 未満', en: 'less than 0.00001', zh: '小于 0.00001' };
export function miText(j: Joint, i: number, lang: Lang = 'ja') {
  if (independent(j)) return '0.000';
  if (i < 0.000005) return BELOW[lang];
  return i < 0.0005 ? i.toFixed(5) : i.toFixed(3);
}

// The digits venn-band shows H(X), H(Y) and H(X, Y) with: 5 when I(X;Y) is shown with 5 (so the formula's terms match its
// answer), else 3.
export const miDigits = (j: Joint, i: number) => (!independent(j) && i < 0.0005 ? 5 : 3);

// Rounded the way fmt() shows it, as a number.
const rounded = (x: number, digits: number) => Number(x.toFixed(digits));

// I(X;Y) = H(X) + H(Y) − H(X, Y) with the shown numbers, and whether those shown numbers add up (they need not: each is
// rounded on its own). Not checked when I is shown as "0.00001 未満" or 0 by independence.
export function miFormulaAddsUp(j: Joint, e: Entropies) {
  const d = miDigits(j, e.i), t = miText(j, e.i);
  if (!/^[0-9.]+$/.test(t)) return true;
  const sum = rounded(e.hx, d) + rounded(e.hy, d) - rounded(e.hxy, d);
  return Math.abs(sum - Number(t)) < 0.5 * 10 ** -(d + 2);
}

// A cell of the joint table: exact to 4 decimals (0.01-step sliders give products with at most 4), trailing zeros dropped
// but at least 2 decimals (0.50, 0.485, 0.2331). Exact presets (1/8 = 0.125) also fit.
export function cellText(x: number) {
  const s = x.toFixed(4).replace(/0+$/, '');
  const [, frac = ''] = s.split('.');
  return frac.length >= 2 ? s : x.toFixed(2);
}
// Whether the four cells as shown add up to 1 (only not with an exact preset value like 3/8 left on one axis).
export function cellsAddUp(j: Joint) {
  return Math.abs(table(j).flat().reduce((s, x) => s + Number(cellText(x)), 0) - 1) < 1e-9;
}

// joint-table's chain rule H(X) + H(Y|X) = H(X, Y) as shown (3 decimals) and whether the shown numbers add up.
export function chainAddsUp(e: Entropies) {
  return Math.abs(rounded(e.hx, 3) + rounded(e.hyGx, 3) - rounded(e.hxy, 3)) < 1e-9;
}

// joint-table's last line, comparing H(Y|X) with H(Y). "=" only when X and Y are independent (as venn-band); the difference
// is taken between the numbers as shown, so it matches them.
const COMPARE = {
  ja: {
    same: 'H(Y|X) = H(Y)：X を知っても Y の迷いは減りません。',
    less: (d: string) => `H(Y|X) は H(Y) より ${d} 小さい：X を知ると Y の迷いが減ります。`,
    slightly: 'H(Y|X) は H(Y) よりわずかに小さい（差は 0.001 未満）：独立ではありません。',
  },
  en: {
    same: "H(Y|X) = H(Y): knowing X doesn't reduce the uncertainty about Y.",
    less: (d: string) => `H(Y|X) is ${d} smaller than H(Y): knowing X reduces the uncertainty about Y.`,
    slightly: 'H(Y|X) is slightly smaller than H(Y) (by less than 0.001): not independent.',
  },
  zh: {
    same: 'H(Y|X) = H(Y)：知道 X 也不会减少 Y 的不确定性。',
    less: (d: string) => `H(Y|X) 比 H(Y) 小 ${d}：知道 X 会减少 Y 的不确定性。`,
    slightly: 'H(Y|X) 比 H(Y) 略小（差小于 0.001）：不是独立的。',
  },
} satisfies Record<Lang, { same: string; less: (d: string) => string; slightly: string }>;
export function compareText(j: Joint, e: Entropies, lang: Lang = 'ja') {
  const t = COMPARE[lang];
  if (independent(j)) return t.same;
  const d = rounded(e.hy, 3) - rounded(e.hyGx, 3);
  if (d >= 0.0005 && e.hy - e.hyGx >= 0.0005) return t.less(d.toFixed(3));
  // The true difference is below 0.0005, or the shown numbers are the same: either way below 0.001.
  return t.slightly;
}

// A preset's label in each language (label.ja is the original, which the tests look presets up by).
export interface Preset { label: Record<Lang, string>; j: Joint; fractions?: [[string, string], [string, string]] }
export const ENTROPY_PRESETS: Preset[] = [
  { label: { ja: '本文の例', en: 'Example in the text', zh: '正文中的例子' }, j: { a: 0.5, b0: 0, b1: 0.5 }, fractions: [['1/2', '0'], ['1/4', '1/4']] },
  { label: { ja: '独立な2枚のコイン', en: '2 independent coins', zh: '2 枚独立的硬币' }, j: { a: 0.5, b0: 0.5, b1: 0.5 }, fractions: [['1/4', '1/4'], ['1/4', '1/4']] },
  { label: { ja: 'Y = X', en: 'Y = X', zh: 'Y = X' }, j: { a: 0.5, b0: 0, b1: 1 }, fractions: [['1/2', '0'], ['0', '1/2']] },
  { label: { ja: '広告と購入（例題3）', en: 'Ads and purchases (Example 3)', zh: '广告与购买（例题 3）' }, j: { a: 3 / 8, b0: 1 / 5, b1: 2 / 3 }, fractions: [['1/2', '1/8'], ['1/8', '1/4']] },
];
export const MI_PRESETS: Preset[] = [
  { label: { ja: '独立', en: 'Independent', zh: '独立' }, j: { a: 0.5, b0: 0.5, b1: 0.5 } },
  { label: { ja: 'Y = X', en: 'Y = X', zh: 'Y = X' }, j: { a: 0.5, b0: 0, b1: 1 } },
  { label: { ja: '会員とクーポン（例題2）', en: 'Members and coupons (Example 2)', zh: '会员与优惠券（例题 2）' }, j: { a: 0.5, b0: 0.4, b1: 0.8 } },
];
