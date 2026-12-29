// What the parallel demos compute (./parallel.tsx).

// workers: a job of 100 minutes, `percent` of which any number of people can share.
export const JOB = 100;
export interface Shared { people: number; alone: number; split: number; total: number; speedup: number }
export function shared(percent: number, people: number): Shared {
  const alone = JOB * (100 - percent) / 100, split = JOB * percent / 100 / people, total = alone + split;
  return { people, alone, split, total, speedup: JOB / total };
}
export const limitOf = (percent: number) => 100 / (100 - percent);

// quorum: three copies of a number, a write that waits for `w` of them and a read that asks `r`.
export const COPIES = ['A', 'B', 'C'] as const;
export const OLD = 12, NEW = 13;
export type Moment = 'before' | 'after' | 'later';
export interface Settings { w: number; r: number; cut: boolean }
// Which copies can be reached: C cannot once its line is cut.
export const reachable = (cut: boolean): number[] => cut ? [0, 1] : [0, 1, 2];
export const canWrite = ({ w, cut }: Settings) => w <= reachable(cut).length;
export const canRead = ({ r, cut }: Settings) => r <= reachable(cut).length;
export function copiesAt(moment: Moment, s: Settings): number[] {
  const wrote = moment === 'before' || !canWrite(s) ? [] : moment === 'after' ? reachable(s.cut).slice(0, s.w) : reachable(s.cut);
  return COPIES.map((_, k) => wrote.includes(k) ? NEW : OLD);
}
// Every group of r copies a read may ask, and the newest number it finds.
export function readings(moment: Moment, s: Settings): { group: number[]; seen: number }[] {
  if (!canRead(s)) return [];
  const values = copiesAt(moment, s), from = reachable(s.cut), groups: number[][] = [];
  const pick = (start: number, group: number[]) => {
    if (group.length === s.r) { groups.push(group); return; }
    for (let k = start; k < from.length; k++) pick(k + 1, [...group, from[k]]);
  };
  pick(0, []);
  return groups.map(group => ({ group, seen: Math.max(...group.map(k => values[k])) }));
}
