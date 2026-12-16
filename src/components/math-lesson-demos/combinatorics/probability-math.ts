// combinatorics/probability's dice-grid demo: the 36 outcomes (big, small) of two dice and six events on them.

export type EventKey = 'sum7' | 'sum10' | 'doubles' | 'six' | 'bigEven' | 'prod6';
export const EVENT_KEYS: EventKey[] = ['sum7', 'sum10', 'doubles', 'six', 'bigEven', 'prod6'];
export const EVENTS: Record<EventKey, (big: number, small: number) => boolean> = {
  sum7: (b, s) => b + s === 7,
  sum10: (b, s) => b + s >= 10,
  doubles: (b, s) => b === s,
  six: (b, s) => b === 6 || s === 6,
  bigEven: b => b % 2 === 0,
  prod6: (b, s) => b * s <= 6,
};

export const CELLS = Array.from({ length: 36 }, (_, i) => ({ big: (i % 6) + 1, small: Math.floor(i / 6) + 1 }));

export function counts(a: EventKey, b: EventKey) {
  const inA = CELLS.filter(c => EVENTS[a](c.big, c.small)).length;
  const inB = CELLS.filter(c => EVENTS[b](c.big, c.small)).length;
  const both = CELLS.filter(c => EVENTS[a](c.big, c.small) && EVENTS[b](c.big, c.small)).length;
  return { a: inA, b: inB, both, union: inA + inB - both };
}

const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
// "10/36 = 5/18", "36/36 = 1", "0/36 = 0", or "18/36 = 1/2".
export function over36(k: number) {
  const g = gcd(k, 36) || 36;
  const n = k / g, d = 36 / g;
  return d === 36 ? `${k}/36` : d === 1 ? `${k}/36 = ${n}` : `${k}/36 = ${n}/${d}`;
}
