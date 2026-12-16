// The numbers behind nn/normalization's axes-cube demo (./normalization.tsx), apart so that the tests can check them
// (../../normalization-demo.test.mjs). A tensor (N, C, H×W) = (4, 8, 6): which cells share one mean and variance.

export type Norm = 'batch' | 'layer' | 'instance' | 'group';
export const N = 4, C = 8, HW = 6;
export const GROUPS = [1, 2, 4, 8] as const;

// The set (one mean and variance) that cell (n, c, *) belongs to, as a number.
export function setOf(norm: Norm, g: number, n: number, c: number) {
  if (norm === 'batch') return c;
  if (norm === 'layer') return n;
  if (norm === 'instance') return n * C + c;
  return n * g + Math.floor(c / (C / g));
}

// How many cells one set holds, and how many sets there are.
export function setSize(norm: Norm, g: number) {
  if (norm === 'batch') return { size: N * HW, count: C };
  if (norm === 'layer') return { size: C * HW, count: N };
  if (norm === 'instance') return { size: HW, count: N * C };
  return { size: (C / g) * HW, count: N * g };
}

// Which of the two faint colours a set that is not picked gets: neighbouring sets alternate.
export function shade(norm: Norm, g: number, n: number, c: number) {
  if (norm === 'batch') return c % 2;
  if (norm === 'layer') return n % 2;
  if (norm === 'instance') return (n + c) % 2;
  return (n + Math.floor(c / (C / g))) % 2;
}
