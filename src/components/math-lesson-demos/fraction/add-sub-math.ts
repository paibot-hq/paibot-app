// fraction/add-sub's common-cut demo: a/b ± c/d, both strips recut into L = lcm(b, d) equal parts.

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export const lcm = (a: number, b: number) => a / gcd(a, b) * b;

export type Op = 'add' | 'sub';

export interface Common { L: number; A: number; C: number; S: number }
// The two fractions over L, and the numerator of the answer over L.
export function common(a: number, b: number, c: number, d: number, op: Op): Common {
  const L = lcm(b, d), A = a * L / b, C = c * L / d;
  return { L, A, C, S: op === 'add' ? A + C : A - C };
}

// a/b < c/d, compared without rounding.
export const less = (a: number, b: number, c: number, d: number) => a * d < c * b;

// What follows "S/L" in the answer: "= 1", a mixed number, or the fraction simplified; TeX, empty when nothing follows.
export function tail(S: number, L: number): string[] {
  if (S === 0) return [];
  if (S === L) return ['1'];
  if (S > L) {
    const r = S - L, g = gcd(r, L);
    const out = [`1\\frac{${r}}{${L}}`];
    if (g > 1) out.push(`1\\frac{${r / g}}{${L / g}}`);
    return out;
  }
  const g = gcd(S, L);
  return g > 1 ? [`\\frac{${S / g}}{${L / g}}`] : [];
}

// Lowering b below a + 1 lowers a to b − 1 (proper fractions only).
export const fitNumerator = (a: number, b: number) => Math.min(a, b - 1);
