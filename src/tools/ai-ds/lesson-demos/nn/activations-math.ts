// The numbers behind nn/activations's derivative-chain demo (./activations.tsx), apart so that the tests can check them
// (../../activations-demo.test.mjs). The weights are left out: the product of the activation's slopes f'(z), n layers.

export type Act = 'sigmoid' | 'tanh' | 'relu';
export const LOG_MIN = -7; // the log scale's left end, 10⁻⁷

// f'(z); null for ReLU at 0, where it has no derivative.
export function slope(act: Act, z: number): number | null {
  if (act === 'sigmoid') { const s = 1 / (1 + Math.exp(-z)); return s * (1 - s); }
  if (act === 'tanh') { const t = Math.tanh(z); return 1 - t * t; }
  if (z === 0) return null;
  return z > 0 ? 1 : 0;
}

export function chain(act: Act, z: number, n: number): number | null {
  const d = slope(act, z);
  return d === null ? null : d ** n;
}

// Where a positive product sits on the log scale (10⁻⁷ to 1), and whether it is pinned at the left end.
export function logPos(x: number) {
  if (!(x > 0)) return { pos: 0, pinned: true };
  const e = Math.log10(x);
  return { pos: Math.max(0, Math.min(1, (e - LOG_MIN) / -LOG_MIN)), pinned: e < LOG_MIN };
}

const SUP: Record<string, string> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

// Three significant figures from 0.001 up, trailing zeros dropped: 0.0625, 0.0156, 0.00391, 0.25, 1; below 0.001 two, as
// 1.2 × 10⁻⁴ (the review asked for 0.0625 rather than 0.063, the quick check's answer).
export function sig3(x: number) {
  if (x === 0) return '0';
  if (x >= 0.001) {
    const s = Number(x.toPrecision(3)).toString();
    return s.includes('e') ? x.toPrecision(3) : s;
  }
  const [m, e] = x.toExponential(1).split('e');
  return `${m} × 10${String(Number(e)).split('').map(c => SUP[c]).join('')}`;
}

// The product written out: "0.25^2 = 0.0625" when the base shown is f'(z) itself, "0.105^4 ≈ 1.2 × 10⁻⁴" when the base
// shown is rounded (so that the line still holds as written).
export function chainText(d: number, n: number) {
  const base = sig3(d), prod = sig3(d ** n);
  if (n === 1) return prod;
  return `${base}^${n} ${Number(base) === d ? '=' : '≈'} ${prod}`;
}
