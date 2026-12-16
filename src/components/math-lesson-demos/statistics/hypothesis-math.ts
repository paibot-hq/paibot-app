// The numbers behind statistics/hypothesis' coin-tail demo (./hypothesis.tsx), tested in tests/unit/math-demos-g3.test.mjs.

// C(n, k), the number of orders of n tosses with exactly k heads.
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

// The orders with at least x heads, N = C(n, x) + … + C(n, n), and the p-value N / 2ⁿ.
export function tail(n: number, x: number) {
  let N = 0;
  for (let k = x; k <= n; k++) N += choose(n, k);
  return { N, total: 2 ** n, p: N / 2 ** n };
}
