// The drawings and the matrices of the demos in ./graphs.tsx.

export interface Figure { id: string; label: string; nodes: readonly { id: string; x: number; y: number }[]; edges: readonly { a: string; b: string; bend?: number }[] }
const node = (id: string, x: number, y: number) => ({ id, x, y });
const edges = (text: string) => text.split(' ').map(pair => ({ a: pair[0], b: pair[1] }));

export const FIGURES: readonly Figure[] = [
  { id: 'house', label: '家', nodes: [node('A', 0.5, 0), node('B', 0.15, 0.4), node('C', 0.85, 0.4), node('D', 0.15, 1), node('E', 0.85, 1)], edges: edges('AB AC BC BD CE DE BE CD') },
  { id: 'butterfly', label: 'ちょう', nodes: [node('A', 0.05, 0.08), node('B', 0.05, 0.92), node('C', 0.5, 0.5), node('D', 0.95, 0.08), node('E', 0.95, 0.92)], edges: edges('AB AC BC CD CE DE') },
  { id: 'window', label: '田の字', nodes: [...'ABCDEFGHI'].map((id, at) => node(id, 0.08 + (at % 3) * 0.42, Math.floor(at / 3) * 0.5)), edges: edges('AB BC DE EF GH HI AD BE CF DG EH FI') },
  // The seven bridges: two banks (A, B), the island (C) and the land to the east (D).
  { id: 'bridges', label: '七つの橋', nodes: [node('A', 0.25, 0), node('B', 0.25, 1), node('C', 0.25, 0.5), node('D', 0.95, 0.5)],
    edges: [{ a: 'A', b: 'C', bend: 16 }, { a: 'A', b: 'C', bend: -16 }, { a: 'B', b: 'C', bend: 16 }, { a: 'B', b: 'C', bend: -16 }, ...edges('AD BD CD')] },
];

export const degree = (figure: Figure, id: string) => figure.edges.reduce((sum, edge) => sum + (edge.a === id ? 1 : 0) + (edge.b === id ? 1 : 0), 0);
export const oddNodes = (figure: Figure) => figure.nodes.map(n => n.id).filter(id => degree(figure, id) % 2 === 1);

// A drawing under way: the nodes visited in order, and the edges used between them.
export interface Stroke { path: readonly string[]; used: readonly number[] }
export const EMPTY: Stroke = { path: [], used: [] };
// The unused edge to `to` from where the pen is, or -1.
const edgeTo = (figure: Figure, { path, used }: Stroke, to: string) => {
  const from = path.at(-1);
  return figure.edges.findIndex((edge, at) => !used.includes(at) && ((edge.a === from && edge.b === to) || (edge.b === from && edge.a === to)));
};
// Where the pen can go next: anywhere to begin with.
export const nextNodes = (figure: Figure, stroke: Stroke) => figure.nodes.map(n => n.id).filter(id => !stroke.path.length || edgeTo(figure, stroke, id) >= 0);
export function draw(figure: Figure, stroke: Stroke, to: string): Stroke {
  if (!nextNodes(figure, stroke).includes(to)) return stroke;
  return { path: [...stroke.path, to], used: stroke.path.length ? [...stroke.used, edgeTo(figure, stroke, to)] : [] };
}
export const undo = ({ path, used }: Stroke): Stroke => ({ path: path.slice(0, -1), used: used.slice(0, -1) });

// An adjacency matrix over A to D: rows are where an edge starts, columns where it ends.
export type Matrix = readonly (readonly number[])[];
export const NAMES = ['A', 'B', 'C', 'D'] as const;
// The lesson's example: the edges AB, AC, BC and CD.
export const START: Matrix = [[0, 1, 1, 0], [1, 0, 1, 0], [1, 1, 0, 1], [0, 0, 1, 0]];
export const flip = (matrix: Matrix, i: number, j: number, directed: boolean): Matrix =>
  matrix.map((row, r) => row.map((x, c) => (r === i && c === j) || (!directed && r === j && c === i) ? 1 - x : x));
// Without directions, an arrow either way becomes the edge.
export const symmetric = (matrix: Matrix): Matrix => matrix.map((row, i) => row.map((x, j) => x | matrix[j][i]));
export const rowSums = (matrix: Matrix) => matrix.map(row => row.reduce((a, b) => a + b, 0));
export const columnSums = (matrix: Matrix) => matrix.map((_, j) => matrix.reduce((sum, row) => sum + row[j], 0));
export function connected(matrix: Matrix) {
  const seen = new Set([0]);
  for (const at of seen) matrix[at].forEach((x, to) => { if (x) seen.add(to); });
  return seen.size === matrix.length;
}
export const isTree = (matrix: Matrix) => connected(matrix) && rowSums(matrix).reduce((a, b) => a + b, 0) === 2 * (matrix.length - 1);
