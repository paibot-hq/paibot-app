// The numbers behind arch/skip-connections' paths demo (./skip-connections.tsx), apart so that the tests can check them
// (../../skip-connections-demo.test.mjs). Three scalar residual blocks y = F(x) + x; block i's F has derivative a_i, the
// shortcut 1; the upstream gradient is 1.

export type Lane = 'F' | 'skip';
export type Path = readonly [Lane, Lane, Lane];

// The 2³ = 8 ways back to the input, block 1 to 3; the all-F path first, the all-shortcut path last.
export const PATHS: Path[] = (['F', 'skip'] as const).flatMap(l1 => (['F', 'skip'] as const).flatMap(l2 => (['F', 'skip'] as const).map(l3 => [l1, l2, l3] as const)));

export const factor = (path: Path, a: readonly number[]) => path.reduce((p, lane, i) => p * (lane === 'F' ? a[i] : 1), 1);
export const total = (a: readonly number[], skip: boolean) => (skip ? PATHS.reduce((s, p) => s + factor(p, a), 0) : a[0] * a[1] * a[2]);
export const product = (a: readonly number[]) => (1 + a[0]) * (1 + a[1]) * (1 + a[2]);

// A number to as many decimals as it needs (up to 6; a_i are multiples of 0.05), − for minus, never "−0".
export function exact(x: number) {
  const r = Math.round(x * 1e6) / 1e6;
  if (r === 0) return '0';
  return String(r).replace('-', '−');
}

export const A_MIN = -0.5;
export const A_MAX = 0.5;
export const A_START = [0.1, -0.2, 0.05] as const;

// A factor after "×": a negative one in brackets, "×(−0.2)", as in the formulas' (−0.2).
export const times = (shown: string, x: number) => (x < 0 && /^−/.test(shown) ? `(${shown})` : shown);
