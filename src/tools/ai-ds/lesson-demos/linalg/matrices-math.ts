// The numbers behind linalg/matrices' shape-checker demo (./matrices.tsx), apart so that the tests can check them
// (../../matrices-demo.test.mjs).

export type Mat = number[][];

// The fixed small integers the matrices are filled with: A from the first, B from the fourth, row by row, wrapping round.
export const SEQ = [2, 1, 0, 3, -1, 2, 1, -2, 3, 0] as const;
export const A_START = 0;
export const B_START = 3;

export function fill(rows: number, cols: number, start: number): Mat {
  return Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => SEQ[(start + i * cols + j) % SEQ.length]));
}

// The two presets: the lesson's 3×2 and 2×4 (3 people's tastes, 4 films' features), and 例題2's square pair.
export const START = { A: fill(3, 2, A_START), B: fill(2, 4, B_START) };
export const SQUARE = { A: [[2, 1], [0, 3]], B: [[1, 4], [2, -1]] };

export const shape = (m: Mat) => [m.length, m[0]?.length ?? 0] as const;
export const canMultiply = (a: Mat, b: Mat) => a.length > 0 && b.length > 0 && shape(a)[1] === shape(b)[0];

// AB, or null when the inner sizes differ.
export function matmul(a: Mat, b: Mat): Mat | null {
  if (!canMultiply(a, b)) return null;
  const [m, k] = shape(a), n = shape(b)[1];
  return Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => {
    let s = 0;
    for (let t = 0; t < k; t++) s += a[i][t] * b[t][j];
    return s;
  }));
}

const num = (x: number) => (x < 0 ? `(−${-x})` : String(x));
const plain = (x: number) => (x < 0 ? `−${-x}` : String(x));

// "2·3 + 1·(−2) = 4": row i of a times column j of b (0-based), term by term.
export function expansion(a: Mat, b: Mat, i: number, j: number) {
  const k = shape(a)[1];
  let s = 0;
  const terms: string[] = [];
  for (let t = 0; t < k; t++) { terms.push(`${num(a[i][t])}·${num(b[t][j])}`); s += a[i][t] * b[t][j]; }
  return `${terms.join(' + ')} = ${plain(s)}`;
}

// 32768 → "32,768".
export const thousands = (x: number) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// A tensor (B, L, d) times a weight matrix (d', d_k): (B, L, d_k) when d = d', else null.
export function tensorTimes(t: readonly [number, number, number], w: readonly [number, number]) {
  if (t[2] !== w[0]) return null;
  const out = [t[0], t[1], w[1]] as const;
  return { out, count: out[0] * out[1] * out[2] };
}

export const TENSOR_CHOICES = { B: [1, 2, 16, 32], L: [3, 64, 128], d: [4, 256, 512], dk: [5, 16, 32, 64] } as const;
