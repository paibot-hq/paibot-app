// The numbers behind business/analysis-design's demos (./analysis-design.tsx), apart so that the tests can check them
// (../../analysis-design-demo.test.mjs).

// simpson: two designs, 4000 visitors each, split between PC and smartphone; CVRs in %.
export const VISITORS = 4000;
export interface Arm { pcPct: number; cvrPc: number; cvrSp: number }
export const SIMPSON_INITIAL: { a: Arm; b: Arm } = { a: { pcPct: 50, cvrPc: 6.0, cvrSp: 2.0 }, b: { pcPct: 90, cvrPc: 5.5, cvrSp: 1.5 } };

export function armNumbers(arm: Arm) {
  const nPc = Math.round(VISITORS * arm.pcPct / 100), nSp = VISITORS - nPc;
  return { nPc, nSp, overall: (nPc * arm.cvrPc + nSp * arm.cvrSp) / VISITORS };
}
type Winner = 'a' | 'b' | null;
const winner = (a: number, b: number): Winner => (a > b ? 'a' : b > a ? 'b' : null);

// The comparisons, and whether they disagree: every layer with visitors in both designs won by one design (ties count as no
// win) while the other design wins overall.
export function simpson(a: Arm, b: Arm) {
  const na = armNumbers(a), nb = armNumbers(b);
  const layers = [
    { id: 'pc' as const, has: na.nPc > 0 && nb.nPc > 0, win: winner(a.cvrPc, b.cvrPc) },
    { id: 'sp' as const, has: na.nSp > 0 && nb.nSp > 0, win: winner(a.cvrSp, b.cvrSp) },
  ];
  const counted = layers.filter(l => l.has);
  const overall = winner(na.overall, nb.overall);
  const layerWin = counted.length && counted.every(l => l.win !== null && l.win === counted[0].win) ? counted[0].win : null;
  const reversed = layerWin !== null && overall !== null && layerWin !== overall;
  // B weighted by A's mix of devices.
  const bAsA = (a.pcPct / 100) * b.cvrPc + (1 - a.pcPct / 100) * b.cvrSp;
  return { a: na, b: nb, layers, overall, layerWin, reversed, bAsA };
}

// ab-sample-size: visitors per group to tell p_B from p_A (two-sided α, power), with the z values the lesson uses.
export const Z_ALPHA = { 5: 1.96, 1: 2.576 } as const;
export const Z_POWER = { 80: 0.84, 90: 1.2816 } as const;
export type Alpha = keyof typeof Z_ALPHA;
export type Power = keyof typeof Z_POWER;

// n = (z_{1−α/2} + z_{1−β})² {p_A(1−p_A) + p_B(1−p_B)} / (p_B − p_A)², rounded up; null unless p_B > p_A (both as fractions).
export function sampleSize(pA: number, pB: number, alpha: Alpha, power: Power) {
  if (!(pB > pA) || pA < 0 || pB > 1) return null;
  const z = Z_ALPHA[alpha] + Z_POWER[power];
  // Rounded to 1e-9 first so that 8146.000000001 is not taken up to 8147.
  return Math.ceil(Number((z * z * (pA * (1 - pA) + pB * (1 - pB)) / (pB - pA) ** 2).toFixed(9)));
}

// The days the test needs (2n visitors at `daily` a day) and the whole weeks it is run for; null without visitors.
export function duration(n: number, daily: number) {
  if (!(daily > 0)) return null;
  const days = (2 * n) / daily;
  return { days, weeks: Math.ceil(Number((days / 7).toFixed(9))) };
}
