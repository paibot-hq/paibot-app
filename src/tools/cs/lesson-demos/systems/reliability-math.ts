// What the reliability demos compute (./reliability.tsx).

// repair: a machine that runs `mtbf` hours, is repaired for `mttr`, and so on.
export interface Machine { mtbf: number; mttr: number }
export const START: Machine = { mtbf: 80, mttr: 20 };
export const HOURS = 500;
export const availability = ({ mtbf, mttr }: Machine) => mtbf / (mtbf + mttr);
export interface Phase { from: number; to: number; up: boolean }
export function phases({ mtbf, mttr }: Machine, end = HOURS): Phase[] {
  const out: Phase[] = [];
  for (let t = 0, up = true; t < end; up = !up) {
    const to = Math.min(end, t + (up ? mtbf : mttr));
    out.push({ from: t, to, up });
    t = to;
  }
  return out;
}
export const breakdowns = (machine: Machine, end = HOURS) => phases(machine, end).filter(phase => !phase.up).length;

// grid: machine A works `a` times out of ten, B `b` times, whatever the other does: a hundred cells.
export type Link = 'series' | 'parallel';
export type Case = 'both' | 'a' | 'b' | 'none';
export const caseOf = (upA: boolean, upB: boolean): Case => upA ? (upB ? 'both' : 'a') : upB ? 'b' : 'none';
export const works = (link: Link, at: Case) => link === 'series' ? at === 'both' : at !== 'none';
// The cells row by row: A works in the first `a` columns, B in the first `b` rows.
export const cellsOf = (a: number, b: number): Case[] => Array.from({ length: 100 }, (_, k) => caseOf(k % 10 < a, Math.floor(k / 10) < b));
export const counts = (a: number, b: number): Record<Case, number> => {
  const out: Record<Case, number> = { both: 0, a: 0, b: 0, none: 0 };
  for (const at of cellsOf(a, b)) out[at]++;
  return out;
};
export const working = (link: Link, a: number, b: number) => cellsOf(a, b).filter(at => works(link, at)).length;
