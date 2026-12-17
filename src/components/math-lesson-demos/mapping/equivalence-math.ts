// mapping/equivalence's relation demos: a relation R on A = {1, 2, 3, 4} as a 4×4 grid (r[a][b] is (a+1, b+1) ∈ R), its
// three laws with the first counterexample of each, and, for an equivalence relation, its classes.

export type Rel = boolean[][];
export const N = 4;
export const fromPairs = (pairs: readonly (readonly [number, number])[]): Rel => {
  const r = Array.from({ length: N }, () => Array<boolean>(N).fill(false));
  for (const [a, b] of pairs) r[a - 1][b - 1] = true;
  return r;
};
export const START = fromPairs([[1, 1], [2, 2], [3, 3], [4, 4], [1, 3], [3, 1], [2, 4]]);
export const PARTITION_START = fromPairs([[1, 1], [2, 2], [3, 3], [4, 4], [1, 4], [4, 1]]);

export function laws(r: Rel) {
  let reflexive: number | null = null, symmetric: [number, number] | null = null, transitive: [number, number, number] | null = null;
  for (let a = 0; a < N && reflexive === null; a++) if (!r[a][a]) reflexive = a + 1;
  for (let a = 0; a < N && !symmetric; a++) for (let b = 0; b < N && !symmetric; b++) if (r[a][b] && !r[b][a]) symmetric = [a + 1, b + 1];
  for (let a = 0; a < N && !transitive; a++) for (let b = 0; b < N && !transitive; b++) for (let c = 0; c < N && !transitive; c++) {
    if (r[a][b] && r[b][c] && !r[a][c]) transitive = [a + 1, b + 1, c + 1];
  }
  return { reflexive, symmetric, transitive, equivalence: reflexive === null && symmetric === null && transitive === null };
}

// The classes of an equivalence relation, each in increasing order, ordered by their smallest element.
export function classes(r: Rel) {
  const out: number[][] = [];
  const seen = new Set<number>();
  for (let a = 0; a < N; a++) {
    if (seen.has(a)) continue;
    const cls = [];
    for (let b = 0; b < N; b++) if (r[a][b]) { cls.push(b + 1); seen.add(b); }
    out.push(cls);
  }
  return out;
}
export const size = (r: Rel) => r.flat().filter(Boolean).length;
export const symmetrize = (r: Rel): Rel => r.map((row, a) => row.map((v, b) => v || r[b][a]));
export const withDiagonal = (r: Rel): Rel => r.map((row, a) => row.map((v, b) => v || a === b));
