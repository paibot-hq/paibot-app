// transformations/moves's demo math: the six moves of the plane that the lesson names, and the bounds that keep the
// flag's image inside the view (−6 to 6).

export type Move = 'translate' | 'flipX' | 'flipY' | 'ccw' | 'cw' | 'half';
export type Pt = [number, number];

export const MOVES: Move[] = ['translate', 'flipX', 'flipY', 'ccw', 'cw', 'half'];
export const VIEW = 6;
export const P_RANGE = 4;
export const AB_RANGE = 3;

export function apply(move: Move, [x, y]: Pt, a = 0, b = 0): Pt {
  switch (move) {
    case 'translate': return [x + a, y + b];
    case 'flipX': return [x, -y];
    case 'flipY': return [-x, y];
    case 'ccw': return [-y, x];
    case 'cw': return [y, -x];
    case 'half': return [-x, -y];
  }
}

// The flag: P, P + (2, 0), P + (0, 1).
export const flag = ([x, y]: Pt): Pt[] => [[x, y], [x + 2, y], [x, y + 1]];

export const inView = ([x, y]: Pt) => Math.abs(x) <= VIEW + 1e-9 && Math.abs(y) <= VIEW + 1e-9;
export const fits = (move: Move, p: Pt, a = 0, b = 0) => flag(p).every(q => inView(apply(move, q, a, b)));

// The values of a (and of b) for which the translated flag stays in the view, within −3 to 3. Each always contains 0
// while P is within −4 to 4.
export function aBounds(px: number): [number, number] {
  return [Math.max(-AB_RANGE, -VIEW - px), Math.min(AB_RANGE, VIEW - 2 - px)];
}
export function bBounds(py: number): [number, number] {
  return [Math.max(-AB_RANGE, -VIEW - py), Math.min(AB_RANGE, VIEW - 1 - py)];
}
const clamp = (v: number, [lo, hi]: [number, number]) => Math.max(lo, Math.min(hi, v));
// After P moves, a and b are brought back toward 0 just as far as the image needs.
export const fixTranslation = (p: Pt, a: number, b: number): [number, number] => [clamp(a, aBounds(p[0])), clamp(b, bBounds(p[1]))];

// Which point stays where it is: the origin under a turn, a point on the axis under its reflection, every point under the
// translation by (0, 0).
export function fixed(move: Move, [x, y]: Pt, a = 0, b = 0): 'origin' | 'axis' | 'zero' | null {
  if ((move === 'ccw' || move === 'cw' || move === 'half') && x === 0 && y === 0) return 'origin';
  if ((move === 'flipX' && y === 0) || (move === 'flipY' && x === 0)) return 'axis';
  if (move === 'translate' && a === 0 && b === 0) return 'zero';
  return null;
}

const signed = (v: number) => (v < 0 ? ` − ${-v}` : v > 0 ? ` + ${v}` : '');
// "(x, y) → (−y, x)", "(x, y) → (x − 2, y + 1)".
export function rule(move: Move, a = 0, b = 0) {
  const to = {
    translate: `(x${signed(a)}, y${signed(b)})`,
    flipX: '(x, −y)', flipY: '(−x, y)', ccw: '(−y, x)', cw: '(y, −x)', half: '(−x, −y)',
  }[move];
  return `(x, y) → ${to}`;
}

const num = (v: number) => String(v === 0 ? 0 : v).replace('-', '−');
export const coord = ([x, y]: Pt) => `(${num(x)}, ${num(y)})`;
