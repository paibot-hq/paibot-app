// counting/arrangements's tree demo: the tree of the ordered choices of r of n things, its leaves, and the product that
// counts them. With cards and "no 0 in front", the leaves that start with card 0 are left out of the count.

export const MAX_LEAVES = 12;
export const ITEMS = { people: ['A', 'B', 'C', 'D'], cards: ['0', '1', '2', '3'] } as const;
export type Kind = keyof typeof ITEMS;

export const perm = (n: number, r: number) => { let p = 1; for (let i = 0; i < r; i++) p *= n - i; return p; };
export const allowed = (n: number, r: number) => r >= 1 && r <= n && perm(n, r) <= MAX_LEAVES;

// The leaves (each the list of item indices along its branch), in tree order.
export function leaves(n: number, r: number): number[][] {
  const out: number[][] = [];
  const walk = (path: number[]) => {
    if (path.length === r) { out.push(path); return; }
    for (let i = 0; i < n; i++) if (!path.includes(i)) walk([...path, i]);
  };
  walk([]);
  return out;
}

// The factors of the product (n, n − 1, …), the first one less by one when a leading 0 is not allowed, and the count.
export function product(n: number, r: number, noZero: boolean) {
  const factors = Array.from({ length: r }, (_, i) => n - i);
  const dropped = noZero ? perm(n - 1, r - 1) : 0;
  if (noZero) factors[0] = n - 1;
  return { factors, total: perm(n, r) - dropped, dropped };
}
