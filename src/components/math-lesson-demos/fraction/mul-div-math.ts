// fraction/mul-div's demos: a/b × c/d as squares of a grid (area-grid), and p/q ÷ c/d on a double number line
// (double-line): ÷ c gives the amount for 1/d, × d the amount for 1.

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export const reduce = (n: number, d: number): [number, number] => { const g = gcd(n, d); return [n / g, d / g]; };

// The area grid: b × d squares, a × c of them shaded; the area n/m before and after simplifying.
export function areaOf(a: number, b: number, c: number, d: number) {
  const squares = b * d, shaded = a * c;
  return { squares, shaded, simple: reduce(shaded, squares) };
}

// Lowering a denominator below its numerator lowers the numerator to it.
export const fitNum = (n: number, d: number) => Math.min(n, d);

// The double number line: p/q ÷ c (the amount for 1/d dL) and p/q ÷ c × d (for 1 dL), simplified.
export function perOne(p: number, q: number, c: number, d: number) {
  return { perPart: reduce(p, q * c), answer: reduce(p * d, q * c) };
}
