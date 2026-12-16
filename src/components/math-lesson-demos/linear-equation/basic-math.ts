// linear-equation/basic's balance demo: boxes of x g and weights on two pans, ax + b = cx + d, and the moves that keep
// it level (take a box or some weight off both, divide by the boxes).

export interface Pans { la: number; lb: number; ra: number; rb: number }
export const PRESETS: Pans[] = [
  { la: 6, lb: 40, ra: 2, rb: 200 },
  { la: 5, lb: 30, ra: 1, rb: 110 },
  { la: 3, lb: 50, ra: 7, rb: 10 },
];
export const solution = (p: Pans) => (p.rb - p.lb) / (p.la - p.ra);

// One side of the equation as the pan holds it: "6x + 40", "x", "200", "0" when empty.
export function side(a: number, b: number) {
  const parts: string[] = [];
  if (a) parts.push(a === 1 ? 'x' : `${a}x`);
  if (b) parts.push(String(b));
  return parts.length ? parts.join(' + ') : '0';
}
export const equation = (p: Pans) => `${side(p.la, p.lb)} = ${side(p.ra, p.rb)}`;

// Divide: one pan holds only boxes, the other only weight.
export function divisible(p: Pans) {
  if (p.la > 0 && p.lb === 0 && p.ra === 0 && p.rb > 0) return { k: p.la, m: p.rb, boxesLeft: true };
  if (p.ra > 0 && p.rb === 0 && p.la === 0 && p.lb > 0) return { k: p.ra, m: p.lb, boxesLeft: false };
  return null;
}

// When the unknown ends alone on the right ("10 = x"), the same answer read as "x = 10"; null otherwise.
export const flipped = (p: Pans) => (p.la === 0 && p.ra === 1 && p.rb === 0 ? `x = ${p.lb}` : null);
