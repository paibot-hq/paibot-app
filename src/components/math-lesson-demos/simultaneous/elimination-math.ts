// simultaneous/elimination's combine demo: two equations px + qy = r, each times a multiplier, added or subtracted, and
// what is left once a letter is gone.

export type Eq = readonly [number, number, number];
export type Op = 'add' | 'topMinus' | 'bottomMinus';
export const PRESETS: readonly (readonly [Eq, Eq])[] = [
  [[2, 3, 1], [1, -1, 3]],
  [[4, 3, 11], [3, 2, 8]],
  [[1, 1, 9], [1, -1, 3]],
];
export const MULTIPLIERS = [-4, -3, -2, -1, 1, 2, 3, 4];
// The next multiplier up or down, skipping 0 (null past ±4).
export const stepMultiplier = (m: number, d: 1 | -1) => { const i = MULTIPLIERS.indexOf(m) + d; return i >= 0 && i < MULTIPLIERS.length ? MULTIPLIERS[i] : null; };

export const times = (e: Eq, m: number): Eq => [e[0] * m, e[1] * m, e[2] * m];
export function combine(top: Eq, bottom: Eq, op: Op): Eq {
  if (op === 'add') return [top[0] + bottom[0], top[1] + bottom[1], top[2] + bottom[2]];
  if (op === 'topMinus') return [top[0] - bottom[0], top[1] - bottom[1], top[2] - bottom[2]];
  return [bottom[0] - top[0], bottom[1] - top[1], bottom[2] - top[2]];
}

const minus = (v: number) => String(v).replace('-', '−');
// A term "3x", "x", "−x", "−3y"; the first without a plus sign.
function termText(k: number, letter: string, first: boolean) {
  const mag = Math.abs(k) === 1 ? letter : `${Math.abs(k)}${letter}`;
  if (first) return k < 0 ? `−${mag}` : mag;
  return k < 0 ? ` − ${mag}` : ` + ${mag}`;
}
// "2x + 3y = 1", "5x = 10", "−y = −5".
export function eqText(e: Eq) {
  let left = '';
  if (e[0]) left += termText(e[0], 'x', true);
  if (e[1]) left += termText(e[1], 'y', !left);
  return `${left || '0'} = ${minus(e[2])}`;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
// p/q reduced: "2", "−3/5".
export function frac(p: number, q: number) {
  if (q < 0) { p = -p; q = -q; }
  const g = gcd(Math.abs(p), q) || 1;
  p /= g; q /= g;
  return q === 1 ? minus(p) : `${minus(p)}/${q}`;
}

// When one letter is gone: which, the value of the other, and the gone one from the original top equation.
export function solveRest(result: Eq, top: Eq) {
  const [p, q, r] = result;
  if (p !== 0 && q !== 0) return null;
  if (p === 0 && q === 0) return null;
  const letter = p === 0 ? 'y' : 'x';
  const k = p === 0 ? q : p;
  const num = r, den = k; // letter = r / k
  // Substitute into top: a x + b y = c.
  const [a, b, c] = top;
  const other = letter === 'x' ? { letter: 'y' as const, p: c * den - a * num, q: b * den } : { letter: 'x' as const, p: c * den - b * num, q: a * den };
  return { gone: letter === 'x' ? 'y' : 'x', letter, coef: k, value: frac(num, den), other: other.letter, otherValue: frac(other.p, other.q) };
}
