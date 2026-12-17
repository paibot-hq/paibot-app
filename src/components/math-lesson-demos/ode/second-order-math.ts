// The numbers behind ode/second-order's damping demo (./second-order.tsx): y″ + cy′ + ky = 0 with y(0) = 1, y′(0) = 0, split by
// the discriminant of λ² + cλ + k = 0 (tests: tests/unit/math-demos-g4.test.mjs).

export type Damping = 'simple' | 'under' | 'critical' | 'over';

export interface Roots {
  D: number;
  kind: 'real' | 'double' | 'complex';
  l1?: number; l2?: number; // two real roots, l1 > l2
  l?: number; // the double root
  alpha?: number; beta?: number; // α ± βi
}

export function roots(c: number, k: number): Roots {
  const D = c * c - 4 * k;
  if (Math.abs(D) < 1e-9) return { D, kind: 'double', l: -c / 2 };
  if (D > 0) return { D, kind: 'real', l1: (-c + Math.sqrt(D)) / 2, l2: (-c - Math.sqrt(D)) / 2 };
  return { D, kind: 'complex', alpha: -c / 2, beta: Math.sqrt(-D) / 2 };
}

export function damping(c: number, k: number): Damping {
  const r = roots(c, k);
  if (r.kind === 'double') return 'critical';
  if (r.kind === 'real') return 'over';
  return c === 0 ? 'simple' : 'under';
}

// y(t) for y(0) = 1, y′(0) = 0.
export function solution(c: number, k: number, t: number): number {
  const r = roots(c, k);
  if (r.kind === 'real') {
    const { l1, l2 } = r as Required<Pick<Roots, 'l1' | 'l2'>>;
    return (l2 * Math.exp(l1 * t) - l1 * Math.exp(l2 * t)) / (l2 - l1);
  }
  if (r.kind === 'double') return (1 - r.l! * t) * Math.exp(r.l! * t);
  const { alpha, beta } = r as Required<Pick<Roots, 'alpha' | 'beta'>>;
  return Math.exp(alpha * t) * (Math.cos(beta * t) - alpha / beta * Math.sin(beta * t));
}

export const criticalC = (k: number) => 2 * Math.sqrt(k);
