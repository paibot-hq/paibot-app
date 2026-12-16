// integers/congruence's clock demo: a = m q + r with 0 ≤ r < m; a ≡ r (mod m).

export const divmod = (a: number, m: number) => {
  const r = ((a % m) + m) % m;
  return { q: (a - r) / m, r };
};

// Numbers congruent to a in lo..hi, smallest first: at most `count` of them in a row, a among them and as near the middle
// as the ends allow; `before` / `after` say that the list was cut there (the demo prints "…").
export function congruent(a: number, m: number, lo: number, hi: number, count = 6): { list: number[]; before: boolean; after: boolean } {
  const { r } = divmod(a, m);
  const all: number[] = [];
  for (let x = lo + ((r - lo) % m + m) % m; x <= hi; x += m) all.push(x);
  if (all.length <= count) return { list: all, before: false, after: false };
  const at = all.indexOf(a);
  const start = Math.max(0, Math.min(at - Math.floor((count - 1) / 2), all.length - count));
  return { list: all.slice(start, start + count), before: start > 0, after: start + count < all.length };
}
