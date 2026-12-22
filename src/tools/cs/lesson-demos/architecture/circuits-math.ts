// The circuits of the demos in ./circuits.tsx, as pure functions: gates, the full adder and four of them in a row, the latch made of
// two NOR gates, and what a flip-flop and a transparent latch keep as the clock and D change.

export type Bit = 0 | 1;
export const and = (a: Bit, b: Bit): Bit => (a && b ? 1 : 0);
export const or = (a: Bit, b: Bit): Bit => (a || b ? 1 : 0);
export const xor = (a: Bit, b: Bit): Bit => (a === b ? 0 : 1);
export const not = (a: Bit): Bit => (a ? 0 : 1);
export const nand = (a: Bit, b: Bit): Bit => not(and(a, b));
export const nor = (a: Bit, b: Bit): Bit => not(or(a, b));

// Every wire of a full adder made of two half adders and an OR gate.
export interface Adder { a: Bit; b: Bit; carryIn: Bit; half: Bit; carry1: Bit; carry2: Bit; sum: Bit; carryOut: Bit }
export function fullAdder(a: Bit, b: Bit, carryIn: Bit): Adder {
  const half = xor(a, b), carry1 = and(a, b), sum = xor(half, carryIn), carry2 = and(half, carryIn);
  return { a, b, carryIn, half, carry1, carry2, sum, carryOut: or(carry1, carry2) };
}

// Numbers as bits, the highest first, added from the lowest place up: digits[0] is the ones place.
export function ripple(a: readonly Bit[], b: readonly Bit[]): Adder[] {
  const digits: Adder[] = [];
  for (let place = a.length - 1, carry: Bit = 0; place >= 0; place--) {
    const digit = fullAdder(a[place], b[place], carry);
    digits.push(digit);
    carry = digit.carryOut;
  }
  return digits;
}
export const valueOf = (bits: readonly Bit[]) => bits.reduce<number>((sum, bit) => sum * 2 + bit, 0);

// Two NOR gates, each fed the other's output. With S and R both 1 both outputs are 0 (not allowed).
export interface Latch { s: Bit; r: Bit; q: Bit; notQ: Bit }
export function latch(before: Latch, s: Bit, r: Bit): Latch {
  let { q, notQ } = before;
  for (let round = 0; round < 4; round++) {
    const next = nor(r, notQ);
    [q, notQ] = [next, nor(s, next)];
  }
  return { s, r, q, notQ };
}
export const LATCH_START: Latch = { s: 0, r: 0, q: 0, notQ: 1 };

// A clock and an input D; `edge` is kept by a D flip-flop (it takes D only as the clock goes from 0 to 1), `level` by a latch that
// passes D for as long as the clock is 1.
export interface Clocked { clock: Bit; d: Bit; edge: Bit; level: Bit }
export const CLOCK_START: Clocked = { clock: 0, d: 0, edge: 0, level: 0 };
export function clocked(before: Clocked, clock: Bit, d: Bit): Clocked {
  return { clock, d, edge: before.clock === 0 && clock === 1 ? d : before.edge, level: clock === 1 ? d : before.level };
}
