// addition/carry's ten-frame demo: a + b by making 10 (the number closer to 10 takes what it lacks from the other one),
// and 10 + c − d by taking d from the 10.

export interface MakeTen { big: 'a' | 'b'; give: number; rest: number; sum: number; steps: string }

// null when a + b does not pass 9 (there is no 10 to make).
export function makeTen(a: number, b: number): MakeTen | null {
  const sum = a + b;
  if (sum < 10) return null;
  if (a >= b) {
    const give = 10 - a, rest = b - give;
    return { big: 'a', give, rest, sum, steps: sum === 10 ? `${a} + ${b} = 10` : `${a} + ${b} = ${a} + ${give} + ${rest} = 10 + ${rest} = ${sum}` };
  }
  const give = 10 - b, rest = a - give;
  return { big: 'b', give, rest, sum, steps: sum === 10 ? `${a} + ${b} = 10` : `${a} + ${b} = ${rest} + ${give} + ${b} = ${rest} + 10 = ${sum}` };
}

// 10 + c − d: from the 10 when d is greater than c, straight from the ones otherwise.
export function takeFromTen(c: number, d: number) {
  const result = 10 + c - d;
  if (d > c) return { fromTen: true, result, steps: `${10 + c} − ${d} = (10 − ${d}) + ${c} = ${10 - d} + ${c} = ${result}` };
  return { fromTen: false, result, steps: `${10 + c} − ${d} = ${result}` };
}

// Where each counter sits after making 10, as [frame, cell] (frame 0 the left one, cells 0–9 filled from the top row,
// left to right): the last `give` counters of the smaller number move into the bigger number's empty cells.
export function placesAfter(a: number, b: number): { a: [number, number][]; b: [number, number][] } {
  const m = makeTen(a, b);
  const at = (frame: number, count: number) => Array.from({ length: count }, (_, i) => [frame, i] as [number, number]);
  const A = at(0, a), B = at(1, b);
  if (!m) return { a: A, b: B };
  if (m.big === 'a') for (let k = 0; k < m.give; k++) B[b - 1 - k] = [0, a + k];
  else for (let k = 0; k < m.give; k++) A[a - 1 - k] = [1, b + k];
  return { a: A, b: B };
}
