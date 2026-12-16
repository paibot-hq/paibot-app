// mapping/injective's arrows demos: a map f from X = {1, …} to Y = {a, …} (f[i] is the index in Y of f(i + 1)), whether
// it is injective (no two arrows meet) and surjective (every y is reached).

export const MIN = 2, MAX = 5;
export const yName = (j: number) => 'abcde'[j];

export function judge(f: readonly number[], ySize: number) {
  const into = Array.from({ length: ySize }, (_, j) => f.flatMap((t, i) => (t === j ? [i + 1] : [])));
  const clash = into.findIndex(xs => xs.length >= 2);
  const missed = into.findIndex(xs => xs.length === 0);
  return {
    into,
    injective: clash < 0,
    surjective: missed < 0,
    clash: clash < 0 ? null : { y: clash, xs: into[clash] },
    missed: missed < 0 ? null : missed,
  };
}

// Resize X (a new element points to a) or Y (arrows to a removed element move to a).
export const resizeX = (f: readonly number[], n: number) => Array.from({ length: n }, (_, i) => f[i] ?? 0);
export const resizeY = (f: readonly number[], m: number) => f.map(t => (t < m ? t : 0));
