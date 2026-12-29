// The lists and the probabilities of the demos in ./counting.tsx.

const LETTERS = 'ABCDE';

// Every way to line up `r` of the first `n` letters, each letter at most once.
export function arrangements(n: number, r: number): string[] {
  if (r === 0) return [''];
  return arrangements(n, r - 1).flatMap(start => [...LETTERS.slice(0, n)].filter(letter => !start.includes(letter)).map(letter => start + letter));
}

// The same, gathered by who is in them: one group a combination, named by its letters in order.
export function gathered(n: number, r: number): { group: string; ways: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const way of arrangements(n, r)) {
    const group = [...way].sort().join('');
    groups.set(group, [...(groups.get(group) ?? []), way]);
  }
  return [...groups].map(([group, ways]) => ({ group, ways }));
}

// "5 × 4 × 3": the numbers multiplied for r of n in a row (r! for n = r).
export const falling = (n: number, r: number) => Array.from({ length: r }, (_, k) => n - k);
export const product = (xs: readonly number[]) => xs.reduce((a, b) => a * b, 1);

// The probability of k successes in n independent tries of probability p, for k = 0 up to `last`; the rest together at the end.
export function hits(n: number, p: number, last: number): number[] {
  const out: number[] = [];
  let term = (1 - p) ** n;
  for (let k = 0; k <= last; k++) {
    out.push(term);
    term *= (n - k) / (k + 1) * p / (1 - p);
  }
  return [...out, Math.max(0, 1 - out.reduce((a, b) => a + b, 0))];
}
export const atLeastOne = (n: number, p: number) => 1 - (1 - p) ** n;
