// What the demos of security/fundamentals (./fundamentals.tsx) compute.

// copies: a notebook copied to n places. Each place, on its own, loses its copy with probability LOSS and leaks it with
// probability LEAK. With encryption, reading takes a key too, kept in one place that has its own (smaller) chances.
export const LOSS = 0.1, LEAK = 0.1, KEY_LOSS = 0.01, KEY_LEAK = 0.01;
export function copiesRisk(n: number, encrypted: boolean): { lost: number; leaked: number } {
  const everyCopyLost = LOSS ** n, someCopyLeaks = 1 - (1 - LEAK) ** n;
  return encrypted
    ? { lost: 1 - (1 - everyCopyLost) * (1 - KEY_LOSS), leaked: someCopyLeaks * KEY_LEAK }
    : { lost: everyCopyLost, leaked: someCopyLeaks };
}
// A probability as a percentage of three significant digits, so that a very small one is not shown as 0%.
export const percent = (p: number) => `${Number((p * 100).toPrecision(3))}%`;

// holes: four threats over ten years, each hurting only through its own hole. `each` is one time's damage in 万円.
export interface Hole { threat: string; hole: string; times: number; each: number }
export const HOLES: readonly Hole[] = [
  { threat: '怪しいメールの添付', hole: '添付を何でも開ける設定', times: 120, each: 1 },
  { threat: '端末の置き忘れ', hole: '端末の中身が読める', times: 20, each: 20 },
  { threat: '機器の故障', hole: '写しを取っていない', times: 10, each: 30 },
  { threat: '川の氾濫', hole: '機器が1階の床にある', times: 1, each: 200 },
];
export const MOST_CLOSED = 2;
export const damage = (at: number, closed: readonly number[]) => closed.includes(at) ? 0 : HOLES[at].times * HOLES[at].each;
export const totalDamage = (closed: readonly number[]) => HOLES.reduce((sum, _, at) => sum + damage(at, closed), 0);
export function leastDamage(): number {
  let least = Infinity;
  for (let a = 0; a < HOLES.length; a++) for (let b = a + 1; b < HOLES.length; b++) least = Math.min(least, totalDamage([a, b]));
  return least;
}
