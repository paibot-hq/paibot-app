// The numbers behind series/taylor's degree demo (./taylor.tsx): the Maclaurin polynomials T_n of sin x, cos x, eˣ and
// 1/(1 + x²), their coefficients as fractions, and the one-line formula the demo writes above the figure (tests:
// tests/unit/math-demos-g4.test.mjs).

export type TaylorKey = 'sin' | 'cos' | 'exp' | 'bump';

export interface TaylorCurve {
  key: TaylorKey;
  label: string;
  f: (x: number) => number;
  n0: number; x0: number; nMax: number; xMax: number; // x₀ in −xMax … xMax
  view: { x: [number, number]; y: [number, number] };
}

export const CURVES: readonly TaylorCurve[] = [
  { key: 'sin', label: 'sin x', f: Math.sin, n0: 3, x0: 2, nMax: 15, xMax: 6.9, view: { x: [-7, 7], y: [-2, 2] } },
  { key: 'cos', label: 'cos x', f: Math.cos, n0: 2, x0: 2, nMax: 15, xMax: 6.9, view: { x: [-7, 7], y: [-2, 2] } },
  { key: 'exp', label: 'eˣ', f: Math.exp, n0: 2, x0: 1, nMax: 15, xMax: 2.9, view: { x: [-3, 3], y: [-1, 8] } },
  { key: 'bump', label: '1/(1+x²)', f: x => 1 / (1 + x * x), n0: 2, x0: 0.5, nMax: 12, xMax: 1.9, view: { x: [-2, 2], y: [-1.5, 2] } },
];

const factorial = (k: number) => { let p = 1; for (let i = 2; i <= k; i++) p *= i; return p; };

// The k-th coefficient as a fraction num/den in lowest terms (num 0 when the term is missing).
export function coefficient(key: TaylorKey, k: number): { num: number; den: number } {
  switch (key) {
    case 'sin': return k % 2 ? { num: (k - 1) % 4 ? -1 : 1, den: factorial(k) } : { num: 0, den: 1 };
    case 'cos': return k % 2 ? { num: 0, den: 1 } : { num: k % 4 ? -1 : 1, den: factorial(k) };
    case 'exp': return { num: 1, den: factorial(k) };
    case 'bump': return k % 2 ? { num: 0, den: 1 } : { num: k % 4 ? -1 : 1, den: 1 };
  }
}

export function taylor(key: TaylorKey, n: number, x: number): number {
  let sum = 0;
  for (let k = 0; k <= n; k++) {
    const { num, den } = coefficient(key, k);
    if (num) sum += num / den * x ** k;
  }
  return sum;
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', SUB = '₀₁₂₃₄₅₆₇₈₉';
const sup = (k: number) => [...String(k)].map(d => SUP[Number(d)]).join('');
export const sub = (k: number) => [...String(k)].map(d => SUB[Number(d)]).join('');
const power = (k: number) => (k === 0 ? '' : k === 1 ? 'x' : `x${sup(k)}`);

// One term without its sign: "1", "x", "x³/6", "x⁹/9!" (factorial: the denominator as k!).
function body(k: number, den: number, factorialForm: boolean): string {
  if (k === 0) return '1';
  if (den === 1) return power(k);
  return `${power(k)}/${factorialForm ? `${k}!` : den}`;
}

export const FORMULA_MAX = 28; // characters that fit one line at 360px

// "Tₙ = …": every nonzero term up to degree n, or, when that is longer than FORMULA_MAX, the first two terms, "…" and the
// last term (its sign before it; its denominator as k! when it has 4 digits or more).
export function formula(key: TaylorKey, n: number): string {
  const terms: { k: number; sign: 1 | -1; den: number }[] = [];
  for (let k = 0; k <= n; k++) {
    const { num, den } = coefficient(key, k);
    if (num) terms.push({ k, sign: num > 0 ? 1 : -1, den });
  }
  const head = `T${sub(n)} = `;
  if (!terms.length) return `${head}0`;
  const join = (list: typeof terms, factorialLast: boolean) => list.map((term, i) => {
    const text = body(term.k, term.den, factorialLast && i === list.length - 1);
    return i === 0 ? (term.sign < 0 ? `−${text}` : text) : `${term.sign < 0 ? ' − ' : ' + '}${text}`;
  }).join('');
  const full = head + join(terms, false);
  if ([...full].length <= FORMULA_MAX || terms.length <= 3) return full;
  const last = terms[terms.length - 1];
  const lastText = body(last.k, last.den, last.den >= 1000);
  return `${head}${join(terms.slice(0, 2), false)} + … ${last.sign < 0 ? '−' : '+'} ${lastText}`;
}

// Whether the n-th coefficient is 0 (then Tₙ = Tₙ₋₁).
export const zeroCoefficient = (key: TaylorKey, n: number) => n >= 1 && coefficient(key, n).num === 0;
