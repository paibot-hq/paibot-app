// The numbers behind ode/separable's slope-field demos (./separable.tsx): four first-order equations y′ = f(x, y), their
// direction fields, a solution curve by 4th-order Runge–Kutta from a starting point on x = x₀, and the exact solutions the
// readout writes (tests: tests/unit/math-demos-g4.test.mjs).

export type EqKey = 'cooling' | 'square' | 'drip' | 'wave';

export interface Equation {
  key: EqKey;
  label: string; // the equation, the same in every language
  f: (x: number, y: number) => number;
  view: { x: [number, number]; y: [number, number] };
  names: [string, string]; // the axes: t and T, x and y, …
  start: [number, number]; // the starting value's range
  snap: number; // the starting value's step: 1 °C for the coffee (so that 20 and 90 are easy to reach by touch), else 0.1
  presets?: readonly number[]; // starting values with a button
  y0: number; // the first starting value
  exact: (y0: number, x: number) => number;
  particular?: (x: number) => number; // drawn dotted (the linear equations)
}

export const EQUATIONS: Record<EqKey, Equation> = {
  cooling: {
    key: 'cooling', label: 'T′ = −0.1(T − 20)', f: (_t, T) => -0.1 * (T - 20), view: { x: [0, 40], y: [0, 100] }, names: ['t', 'T'],
    start: [1, 99], snap: 1, presets: [20, 90], y0: 90, exact: (T0, t) => 20 + (T0 - 20) * Math.exp(-0.1 * t),
  },
  square: {
    key: 'square', label: 'y′ = y²', f: (_x, y) => y * y, view: { x: [-4, 4], y: [-4, 4] }, names: ['x', 'y'],
    start: [-3.8, 3.8], snap: 0.1, y0: 1 / 3, exact: (y0, x) => (y0 === 0 ? 0 : 1 / (1 / y0 - x)),
  },
  drip: {
    key: 'drip', label: 'y′ = 2 − 0.5y', f: (_t, y) => 2 - 0.5 * y, view: { x: [0, 16], y: [-1, 7] }, names: ['t', 'y'],
    start: [0, 6.8], snap: 0.1, y0: 0, exact: (y0, t) => 4 + (y0 - 4) * Math.exp(-0.5 * t), particular: () => 4,
  },
  wave: {
    key: 'wave', label: 'y′ = −0.5y + 2 sin x', f: (x, y) => -0.5 * y + 2 * Math.sin(x), view: { x: [0, 12], y: [-4, 4] }, names: ['x', 'y'],
    start: [-3.8, 3.8], snap: 0.1, y0: 3,
    exact: (y0, x) => 0.8 * Math.sin(x) - 1.6 * Math.cos(x) + (y0 + 1.6) * Math.exp(-0.5 * x),
    particular: x => 0.8 * Math.sin(x) - 1.6 * Math.cos(x),
  },
};

// The starting point's x: 0 for every equation (the left edge for t ≥ 0, the middle for y′ = y²).
export const START_X = 0;

// The direction field: a 15 × 11 grid over the view, with the slope at each point.
export function field(eq: Equation): { x: number; y: number; m: number }[] {
  const { x: [x0, x1], y: [y0, y1] } = eq.view, out = [];
  for (let i = 0; i < 15; i++) for (let j = 0; j < 11; j++) {
    const x = x0 + (i + 0.5) * (x1 - x0) / 15, y = y0 + (j + 0.5) * (y1 - y0) / 11;
    out.push({ x, y, m: eq.f(x, y) });
  }
  return out;
}

// One branch of the solution from (START_X, y0), to the right (dir 1) or left (−1), by RK4 with step 0.01. It stops once
// the curve is 1 or more outside the view, |y| > 1000, or f is not a number there.
export function branch(eq: Equation, y0: number, dir: 1 | -1): [number, number][] {
  const h = 0.01 * dir, { x: [x0, x1], y: [ylo, yhi] } = eq.view;
  const out: [number, number][] = [[START_X, y0]];
  let x = START_X, y = y0;
  const outside = (px: number, py: number) => px < x0 - 1 || px > x1 + 1 || py < ylo - 1 || py > yhi + 1;
  for (let step = 0; step < 100000; step++) {
    const k1 = eq.f(x, y), k2 = eq.f(x + h / 2, y + h / 2 * k1), k3 = eq.f(x + h / 2, y + h / 2 * k2), k4 = eq.f(x + h, y + h * k3);
    const next = y + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4);
    if (!Number.isFinite(next) || Math.abs(next) > 1000) break;
    x += h; y = next;
    out.push([x, y]);
    if (outside(x, y)) break;
  }
  return out;
}

// y′ = y²: where the solution from y(0) = y0 blows up (x = 1/y0), or null for y0 = 0.
export const blowUp = (y0: number) => (y0 === 0 ? null : 1 / y0);

// The starting value in tenths m (an integer) for a value v: clamped to the equation's range and snapped to its step.
export function snapStart(eq: Equation, v: number): number {
  const [lo, hi] = eq.start;
  return Math.round(Math.round(Math.min(hi, Math.max(lo, v)) / eq.snap) * eq.snap * 10);
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

// y′ = y² from y(0) = m/10 blows up at x = 1/y(0) = 10/m: written exactly, as a decimal when it ends within two places
// (10/4 → "2.5") and as a fraction otherwise (10/7 → "10/7", with `approx` "1.43"); "−" for minus. Null for m = 0.
export function blowUpText(m: number): { exact: string; approx: string | null } | null {
  if (m === 0) return null;
  const d = gcd(10, m), num = 10 / d * Math.sign(m), den = Math.abs(m) / d;
  if (100 % den === 0) return { exact: short(num / den), approx: null };
  return { exact: `${num < 0 ? '−' : ''}${Math.abs(num)}/${den}`, approx: short(num / den) };
}

// A number for the readout: up to two decimals, no trailing zeros, "−" for minus (1/3 → "0.33", 3 → "3").
export const short = (v: number) => {
  const r = Math.round(v * 100) / 100;
  return (Object.is(r, -0) ? 0 : r).toString().replace('-', '−');
};
