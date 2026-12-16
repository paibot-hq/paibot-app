// addition/two-digit's blocks demo: two-digit addition and subtraction as ten-rods and ones, place by place.

export const split = (n: number) => ({ tens: Math.floor(n / 10), ones: n % 10 });

// p + q: the ones added (maybe 10 or more), whether 1 is carried, and the tens with the carry.
export function addParts(p: number, q: number) {
  const a = split(p), b = split(q);
  const ones = a.ones + b.ones, carry = ones >= 10 ? 1 : 0;
  return { ones, carry, onesDigit: ones % 10, tens: a.tens + b.tens + carry, sum: p + q };
}

// p − q: whether a rod is broken (the ones of p less than those of q), and the digits after it.
export function subParts(p: number, q: number) {
  const a = split(p), b = split(q);
  const borrow = a.ones < b.ones;
  const tensLeft = a.tens - (borrow ? 1 : 0), onesLeft = a.ones + (borrow ? 10 : 0);
  return { borrow, tensLeft, onesLeft, onesDigit: onesLeft - b.ones, tensDigit: tensLeft - b.tens, diff: p - q };
}

// The ranges: adding, 10 ≤ p ≤ 98, 1 ≤ q ≤ 89, p + q ≤ 99; subtracting, 10 ≤ p ≤ 99, 1 ≤ q ≤ p.
export const addOk = (p: number, q: number) => p >= 10 && p <= 98 && q >= 1 && q <= 89 && p + q <= 99;
export const subOk = (p: number, q: number) => p >= 10 && p <= 99 && q >= 1 && q <= p;
