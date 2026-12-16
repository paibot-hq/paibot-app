// integers/congruence's clock demo: a = m q + r with 0 ≤ r < m; a ≡ r (mod m).

export const divmod = (a: number, m: number) => {
  const r = ((a % m) + m) % m;
  return { q: (a - r) / m, r };
};

// Numbers congruent to a in lo..hi, smallest first: up to `count`, a itself always among them (the last ones give way).
export function congruent(a: number, m: number, lo: number, hi: number, count = 6): number[] {
  const { r } = divmod(a, m);
  const all: number[] = [];
  for (let x = lo + ((r - lo) % m + m) % m; x <= hi; x += m) all.push(x);
  if (all.length <= count) return all;
  const first = all.slice(0, count);
  return first.includes(a) ? first : [...all.slice(0, count - 1), a];
}
