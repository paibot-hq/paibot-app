// What the graph demos (./graph-representation.tsx) compute. Vertices are numbered from 1; an edge is a pair [from, to], and in an
// undirected graph [1, 2] and [2, 1] are the same edge.

export type Edge = readonly [number, number];
export const COUNT = 5;
export const LESSON_EDGES: readonly Edge[] = [[1, 2], [1, 3], [2, 3], [3, 4], [4, 5]];

export const has = (edges: readonly Edge[], from: number, to: number, directed: boolean) =>
  edges.some(([a, b]) => (a === from && b === to) || (!directed && a === to && b === from));

// The edge between two vertices put in, or taken out when it is there.
export function toggle(edges: readonly Edge[], from: number, to: number, directed: boolean): Edge[] {
  if (!has(edges, from, to, directed)) return [...edges, [from, to]];
  return edges.filter(([a, b]) => !((a === from && b === to) || (!directed && a === to && b === from)));
}

export const matrixOf = (edges: readonly Edge[], directed: boolean, n: number = COUNT) =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => has(edges, i + 1, j + 1, directed) ? 1 : 0));
export const listOf = (edges: readonly Edge[], directed: boolean, n: number = COUNT) =>
  matrixOf(edges, directed, n).map(row => row.flatMap((x, j) => x ? [j + 1] : []));

// The memory of the two forms for n people with `degree` friends each: a byte for a cell of the matrix; four bytes for a number in
// the lists, and four for where each person's list begins.
export function memory(n: number, degree: number) {
  const each = Math.min(degree, n - 1);
  return { matrix: n * n, list: 4 * (n + n * each), each, filled: each / n };
}

// 1,000 bytes are a KB, and so on: "80.4 GB".
export function bytesText(bytes: number) {
  const units = ['バイト', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let k = 0, x = bytes;
  while (x >= 1000 && k < units.length - 1) { x /= 1000; k++; }
  return `${x >= 100 || Number.isInteger(x) ? Math.round(x).toLocaleString('ja-JP') : x.toPrecision(3)} ${units[k]}`;
}
// 100,000,000 → "1億".
export function peopleText(n: number) {
  return n >= 1e8 ? `${(n / 1e8).toLocaleString('ja-JP')}億` : n >= 1e4 ? `${(n / 1e4).toLocaleString('ja-JP')}万` : n.toLocaleString('ja-JP');
}
// A share as a percentage with one digit that counts: "5%", "0.0002%"; "99.9%以上" when it only rounds to 100%.
export function percentText(share: number) {
  const p = share * 100;
  if (p >= 99.5) return p >= 99.95 ? '99.9%以上' : `${p.toFixed(1)}%`;
  return p >= 1 ? `${Math.round(p)}%` : `${p.toFixed(Math.ceil(-Math.log10(p) - 1e-9))}%`;
}
