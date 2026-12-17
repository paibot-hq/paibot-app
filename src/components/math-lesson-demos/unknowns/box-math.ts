// unknowns/box's tape demo: □ + a = b, □ − a = b, a − □ = b and □ × a = b as tape diagrams (a whole and its parts).

export type Mode = 'add' | 'sub' | 'subFrom' | 'mul';
export const MODES: Mode[] = ['add', 'sub', 'subFrom', 'mul'];
export const START: Record<Mode, { a: number; b: number }> = {
  add: { a: 25, b: 60 },
  sub: { a: 30, b: 45 },
  subFrom: { a: 75, b: 40 },
  mul: { a: 3, b: 24 },
};

export function box(mode: Mode, a: number, b: number) {
  return mode === 'add' ? b - a : mode === 'sub' ? b + a : mode === 'subFrom' ? a - b : b / a;
}
export const whole = (mode: Mode, a: number, b: number) => (mode === 'add' ? b : mode === 'sub' ? box(mode, a, b) : mode === 'subFrom' ? a : b);

// Whether a pair can be shown: every number 5 or more and the whole 100 or less; for × a in 2..9 and □ in 1..9.
export function valid(mode: Mode, a: number, b: number) {
  const x = box(mode, a, b);
  if (mode === 'mul') return Number.isInteger(a) && a >= 2 && a <= 9 && Number.isInteger(x) && x >= 1 && x <= 9;
  return x >= 5 && a >= 5 && b >= 5 && whole(mode, a, b) <= 100;
}

// The parts left to right, in the order the equation names them (null is □).
export function parts(mode: Mode, a: number, b: number): (number | null)[] {
  if (mode === 'add') return [null, a];
  if (mode === 'sub') return [a, b];
  if (mode === 'subFrom') return [null, b];
  return Array.from({ length: a }, () => null);
}

// □ by working backward: [left, op, right] of "□ = left op right".
export function backward(mode: Mode, a: number, b: number): [number, '−' | '+' | '÷', number] {
  if (mode === 'add') return [b, '−', a];
  if (mode === 'sub') return [b, '+', a];
  if (mode === 'subFrom') return [a, '−', b];
  return [b, '÷', a];
}

// One press of a − or + button for a or b (d = −1 or 1): by 1, or by 5 while the button is held (`big`); in × mode a keeps
// □ (b follows as a × □) and b moves by a. null when the result cannot be shown.
export function stepAB(mode: Mode, a: number, b: number, key: 'a' | 'b', d: number, big: boolean): { a: number; b: number } | null {
  const n = big && mode !== 'mul' ? 5 : 1;
  let na = a, nb = b;
  if (mode === 'mul') { if (key === 'a') { na = a + d; nb = na * box(mode, a, b); } else nb = b + d * a; }
  else if (key === 'a') na = a + d * n; else nb = b + d * n;
  return valid(mode, na, nb) ? { a: na, b: nb } : null;
}
