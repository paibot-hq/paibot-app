// The numbers behind arch/convolution's slide demo (./convolution.tsx), apart so that the tests can check them
// (../../convolution-demo.test.mjs). A 6×6 input, a 3×3 filter, padding 0/1, stride 1/2, bias 0.

export type Grid = number[][];

export const SIZE = 6;
export const K = 3;
export const BIAS = 0;

// A vertical edge: the left three columns 0, the right three 3.
export const INPUT: Grid = Array.from({ length: SIZE }, () => [0, 0, 0, 3, 3, 3]);

export type FilterKey = 'vertical' | 'horizontal' | 'blur';
export const FILTERS: Record<FilterKey, { label: string; w: Grid }> = {
  vertical: { label: '縦エッジ', w: [[1, 0, -1], [1, 0, -1], [1, 0, -1]] },
  horizontal: { label: '横エッジ', w: [[1, 1, 1], [0, 0, 0], [-1, -1, -1]] },
  blur: { label: 'ぼかし', w: [[1 / 9, 1 / 9, 1 / 9], [1 / 9, 1 / 9, 1 / 9], [1 / 9, 1 / 9, 1 / 9]] },
};

// ⌊(H + 2p − K)/s⌋ + 1 (at least 0).
export const outSize = (h: number, p: number, k: number, s: number) => Math.max(0, Math.floor((h + 2 * p - k) / s) + 1);

// The input with p rows and columns of 0 round it.
export function pad(x: Grid, p: number): Grid {
  const n = x[0]?.length ?? 0;
  const zeros = () => Array(n + 2 * p).fill(0);
  return [...Array.from({ length: p }, zeros), ...x.map(r => [...Array(p).fill(0), ...r, ...Array(p).fill(0)]), ...Array.from({ length: p }, zeros)];
}

// The nine (input, weight) pairs under the window for output cell (r, c), and their sum plus the bias.
export function windowTerms(x: Grid, w: Grid, p: number, s: number, r: number, c: number) {
  const xp = pad(x, p), terms: [number, number][] = [];
  let sum = BIAS;
  for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
    const v = xp[r * s + i]?.[c * s + j] ?? 0;
    terms.push([v, w[i][j]]);
    sum += v * w[i][j];
  }
  return { terms, sum: clean(sum) };
}

export function convolve(x: Grid, w: Grid, p: number, s: number): Grid {
  const n = outSize(x.length, p, K, s);
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => windowTerms(x, w, p, s, r, c).sum));
}

// Every row moved one column right, the left column filled with 0.
export const shiftRight = (x: Grid): Grid => x.map(r => [0, ...r.slice(0, -1)]);

// Rounding noise (1/9 × 9 = 0.999…) taken off.
export function clean(x: number) {
  const r = Math.round(x * 1e9) / 1e9;
  return Object.is(r, -0) ? 0 : r;
}

// A number as shown: an integer as it is, else 2 decimals; − for minus.
export function numText(x: number) {
  const v = clean(x);
  const t = Number.isInteger(v) ? String(v) : v.toFixed(2);
  return t === '-0.00' ? '0.00' : t.replace('-', '−');
}

// A filter weight as shown: the blur's 1/9 as the fraction (0.11 × 9 would read as 0.99, not 1), else as numText.
export function weightText(w: number) {
  return Math.abs(w - 1 / 9) < 1e-12 ? '1/9' : numText(w);
}

// "3×(−1)", "3×1/9": an input times a weight, a negative factor in brackets.
export function termText([x, w]: [number, number]) {
  const f = (v: number, t: string) => (clean(v) < 0 ? `(${t})` : t);
  return `${f(x, numText(x))}×${f(w, weightText(w))}`;
}

export const allZero = (g: Grid) => g.every(r => r.every(v => clean(v) === 0));
export const sameGrid = (a: Grid, b: Grid) => a.length === b.length && a.every((r, i) => r.every((v, j) => clean(v) === clean(b[i][j])));

// Under the outputs before and after "入力を 1 マス右へずらす".
export function shiftText(before: Grid, after: Grid, s: number) {
  const head = '同じ色のマスが同じ値です。';
  if (sameGrid(before, after)) {
    if (allZero(before)) return 'ずらす前と後で出力は同じです（どちらもすべて 0）。';
    return `${head}ずらす前と後で出力は同じです${s === 2 ? '（ストライド 2 では、1 マスのずれが出力に現れないこともあります）' : ''}。`;
  }
  return s === 1 ? `${head}入力を 1 マス右へずらすと、出力の模様も 1 マス右へずれます（端は入りきらずに欠けたり、0 で埋まったりします）。`
    : `${head}ストライド 2 では、1 マスのずれでは模様が同じ形でずれるとは限りません。`;
}
