// signed/four-operations's number-line demo: a + b and a − b on a number line from −10 to 10.

export type Mode = 'add' | 'sub';

// The move made on the line (a − b is a + (−b)) and where it ends.
export const moveOf = (b: number, mode: Mode) => (mode === 'add' ? b : -b);
export const answer = (a: number, b: number, mode: Mode) => a + moveOf(b, mode);
export const fits = (a: number, b: number, mode: Mode) =>
  Math.abs(a) <= 10 && Math.abs(b) <= 10 && Math.abs(answer(a, b, mode)) <= 10;

// Switching mode keeps b unless the answer would leave the line; then b goes back to 0.
export function switchMode(a: number, b: number, mode: Mode): { b: number; reset: boolean } {
  return fits(a, b, mode) ? { b, reset: false } : { b: 0, reset: true };
}

// "−5" for −5 (a minus sign, not a hyphen); `signed` writes +4 and −5 in brackets, as the lesson does with a term.
export const num = (x: number) => String(x).replace('-', '−');
export const term = (x: number) => (x > 0 ? `(+${x})` : x < 0 ? `(${num(x)})` : '0');
export const first = (x: number) => (x < 0 ? `(${num(x)})` : num(x));

export function equation(a: number, b: number, mode: Mode) {
  return `${first(a)} ${mode === 'add' ? '+' : '−'} ${term(b)} = ${num(answer(a, b, mode))}`;
}

// Which rule the sum a + m (m the move) follows.
export type Rule = 'zero-move' | 'zero-start' | 'cancel' | 'same' | 'different';
export function ruleOf(a: number, m: number): Rule {
  if (m === 0) return 'zero-move';
  if (a === 0) return 'zero-start';
  if (a + m === 0) return 'cancel';
  return Math.sign(a) === Math.sign(m) ? 'same' : 'different';
}
