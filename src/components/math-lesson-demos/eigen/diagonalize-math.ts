// The numbers behind eigen/diagonalize's power demo (./diagonalize.tsx), tested in tests/unit/math-demos-g3.test.mjs.

// The moves between the two towns: x_{k+1} = A x_k with A = (0.8 0.3; 0.2 0.7), eigenvalues 1 (eigenvector (3, 2)) and
// 0.5 (eigenvector (−1, 1)). Of 100 people, x₀ = (a₀, 100 − a₀) = 20(3, 2) + c(−1, 1) with c = 60 − a₀.
export const A = [[0.8, 0.3], [0.2, 0.7]] as const;

// a_k = 60 + (a₀ − 60)·0.5^k, from the eigenvector split.
export const aK = (a0: number, k: number) => 60 + (a0 - 60) * 0.5 ** k;

// a_k by multiplying by A k times (the same numbers, up to rounding).
export function aKbyMatrix(a0: number, k: number): number {
  let x = a0, y = 100 - a0;
  for (let i = 0; i < k; i++) [x, y] = [A[0][0] * x + A[0][1] * y, A[1][0] * x + A[1][1] * y];
  return x;
}

// The k at which a_k = 50 (the two lines cross), for a₀ < 50: log₂((60 − a₀)/10); null otherwise.
export const crossK = (a0: number) => (a0 < 50 ? Math.log2((60 - a0) / 10) : null);
