// The numbers behind linear-system/solutions' two-lines demo (./solutions.tsx), tested in tests/unit/math-demos-g3.test.mjs.

// ① x + 2y = 3, ② 2x + ky = c: the two ranks and the solutions.
export function solve(k: number, c: number) {
  if (k !== 4) {
    const y = (c - 6) / (k - 4), x = 3 - 2 * y;
    return { rankA: 2, rankAb: 2, kind: 'one' as const, x, y };
  }
  return c === 6 ? { rankA: 1, rankAb: 1, kind: 'many' as const } : { rankA: 1, rankAb: 2, kind: 'none' as const };
}
