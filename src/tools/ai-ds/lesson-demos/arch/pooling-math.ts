// The numbers behind arch/pooling's grid demo (./pooling.tsx), apart so that the tests can check them
// (../../pooling-demo.test.mjs). A 4×4 feature map, 2×2 windows with stride 2.

import type { Lang } from '../lang';

export type Grid = number[][];
export type Mode = 'max' | 'avg' | 'gap';

export const INITIAL: Grid = [[2, 1, 0, 3], [4, 0, 1, 1], [1, 1, 5, 2], [0, 3, 2, 6]];

// The cells of window (wr, wc), row by row: top-left, top-right, bottom-left, bottom-right.
export const windowCells = (wr: number, wc: number): [number, number][] => [[2 * wr, 2 * wc], [2 * wr, 2 * wc + 1], [2 * wr + 1, 2 * wc], [2 * wr + 1, 2 * wc + 1]];
export const windowOf = (r: number, c: number) => 2 * Math.floor(r / 2) + Math.floor(c / 2); // 0-3, row by row

// The largest value of a window, the cell chosen (the first of the ties, row by row: the one nearest the top left) and
// whether there was a tie.
export function windowMax(x: Grid, wr: number, wc: number) {
  const cells = windowCells(wr, wc);
  let best = cells[0];
  for (const cell of cells) if (x[cell[0]][cell[1]] > x[best[0]][best[1]]) best = cell;
  const value = x[best[0]][best[1]];
  return { value, at: best, tie: cells.filter(([r, c]) => x[r][c] === value).length > 1 };
}

export function pool(x: Grid, mode: Mode): number[][] {
  if (mode === 'gap') return [[x.flat().reduce((a, b) => a + b, 0) / 16]];
  return [0, 1].map(wr => [0, 1].map(wc => mode === 'max' ? windowMax(x, wr, wc).value
    : windowCells(wr, wc).reduce((s, [r, c]) => s + x[r][c], 0) / 4));
}

// The gradient that comes back to each input cell when every output cell receives 1.
export function backward(x: Grid, mode: Mode): number[][] {
  if (mode === 'gap') return x.map(r => r.map(() => 1 / 16));
  if (mode === 'avg') return x.map(r => r.map(() => 0.25));
  const g = x.map(r => r.map(() => 0));
  for (const wr of [0, 1]) for (const wc of [0, 1]) { const [r, c] = windowMax(x, wr, wc).at; g[r][c] = 1; }
  return g;
}

// GAP's formula, its words in each language.
const GAP_SUM: Record<Lang, (s: number) => string> = {
  ja: s => `（16 マスの合計 ${s}）/ 16`,
  en: s => `(sum of the 16 cells ${s}) / 16`,
  zh: s => `（16 个格子之和 ${s}）/ 16`,
};

// "max(2, 1, 4, 0) = 4", "(2 + 1 + 4 + 0) / 4 = 1.75", "(… 16 values …) / 16 = 1.88".
export function formula(x: Grid, mode: Mode, wr = 0, wc = 0, lang: Lang = 'ja') {
  if (mode === 'gap') { const s = x.flat().reduce((a, b) => a + b, 0); return `${GAP_SUM[lang](s)} = ${num(s / 16)}`; }
  const v = windowCells(wr, wc).map(([r, c]) => x[r][c]);
  return mode === 'max' ? `max(${v.join(', ')}) = ${Math.max(...v)}` : `(${v.join(' + ')}) / 4 = ${num(v.reduce((a, b) => a + b, 0) / 4)}`;
}

// An integer as it is, else 2 decimals.
export const num = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

export const increment = (x: Grid, r: number, c: number): Grid => x.map((row, i) => row.map((v, j) => (i === r && j === c ? (v + 1) % 10 : v)));
export const shiftRight = (x: Grid): Grid => x.map(r => [0, ...r.slice(0, -1)]);
