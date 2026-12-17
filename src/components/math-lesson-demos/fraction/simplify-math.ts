// fraction/simplify's regroup demo: a/b on a strip, cut finer (×k) or regrouped (÷k) without changing its size.

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export const MAX_DEN = 24;

export const canSplit = (b: number, k: number) => b * k <= MAX_DEN;
export const canMerge = (a: number, b: number, k: number) => a % k === 0 && b % k === 0;
export const lowest = (a: number, b: number) => gcd(a, b) === 1;

// The chain of equal fractions written under the strip: the newest 4.
export function pushChain(chain: [number, number][], next: [number, number]): [number, number][] {
  return [...chain, next].slice(-4);
}
