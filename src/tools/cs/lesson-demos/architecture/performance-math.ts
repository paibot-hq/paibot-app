// What the demos of ./performance.tsx work out: how long a program takes from its clock, CPI and instructions, and which stage
// every instruction is in at each clock, one at a time, overlapped, held up and two abreast.

// clock in GHz, count in 億 (10^8 instructions).
export interface Cpu { clock: number; cpi: number; count: number }
export const milliseconds = ({ clock, cpi, count }: Cpu) => count * cpi / clock * 100;
export const mips = ({ clock, cpi }: Cpu) => clock / cpi * 1000;
export const RIVAL: Cpu = { clock: 3, cpi: 1.2, count: 10 };
export const START: Cpu = { clock: 4, cpi: 2, count: 10 };
// Who ends first, and the one sentence that says why: only what is true of these numbers.
export type Winner = 'a' | 'b' | 'draw';
export function verdict(a: Cpu, b: Cpu = RIVAL): { won: Winner; text: string } {
  const mine = milliseconds(a), theirs = milliseconds(b), cpiUp = a.cpi > b.cpi + 1e-6, countUp = a.count > b.count;
  if (Math.abs(mine - theirs) < 0.5) {
    const same = a.clock === b.clock && !cpiUp && a.cpi > b.cpi - 1e-6 && a.count === b.count;
    return { won: 'draw', text: same ? '引き分けです。いまは、A と B の数字が全部同じです。' : '引き分けです。3つの数字の組み合わせが違っても、かかる時間は同じになりました。' };
  }
  if (mine < theirs) return { won: 'a', text: `A の勝ちです。${a.clock < b.clock ? 'クロックで負けていても、' : ''}同じ仕事が ${Math.round(theirs - mine)} ミリ秒早く終わりました。` };
  const why = cpiUp && countUp ? '1命令にかかるクロックも、こなす命令の数も多いからです。' : cpiUp ? '1命令にかかるクロックが多すぎました。' : countUp ? 'こなす命令の数が多すぎました。' : 'クロックの低さが響きました。';
  if (mips(a) > mips(b) + 0.5) return { won: 'b', text: 'MIPS は A のほうが高いのに、A の負けです。こなす命令の数が多すぎました。' };
  return { won: 'b', text: `${a.clock > b.clock ? 'クロックは A のほうが高いのに、' : ''}A の負けです。${why}` };
}

export const STAGES = ['取', '解', '実', '書'] as const;
// A row of the chart: the clock (from 1) at which each cell stands, what is written in it, and whether it was work or was lost.
export interface Slot { clock: number; text: string; kind: 'work' | 'wait' | 'lost' }
export interface Row { name: string; slots: Slot[]; useful: boolean }

const full = (name: string, start: number, wait = 0): Row => ({
  name, useful: true,
  slots: [
    { clock: start, text: STAGES[0], kind: 'work' },
    ...Array.from({ length: wait }, (_, i): Slot => ({ clock: start + 1 + i, text: '待', kind: 'wait' })),
    ...STAGES.slice(1).map((text, i): Slot => ({ clock: start + 1 + wait + i, text, kind: 'work' })),
  ],
});

export const WAYS = [
  { value: 'single', label: '1つずつ' }, { value: 'pipeline', label: '流れ作業' }, { value: 'data', label: 'データ待ち' },
  { value: 'branch', label: '分岐' }, { value: 'wide', label: '2本並べる' },
] as const;
export type Way = (typeof WAYS)[number]['value'];
// Four instructions that are done, in each way.
export function schedule(way: Way): Row[] {
  const names = ['命令1', '命令2', '命令3', '命令4'];
  if (way === 'single') return names.map((name, i) => full(name, 1 + i * STAGES.length));
  if (way === 'pipeline') return names.map((name, i) => full(name, 1 + i));
  if (way === 'wide') return names.map((name, i) => full(name, 1 + Math.floor(i / 2)));
  // Instruction 2 reads what 1 writes: it is decoded (and its inputs read) only after 1 has written. The ones behind it wait too.
  if (way === 'data') return [full(names[0], 1), full(names[1], 2, 2), full(names[2], 5), full(names[3], 6)];
  // The branch is settled at the end of its third stage; the two fetched meanwhile are thrown away.
  return [
    full('分岐', 1),
    { name: '捨てる', useful: false, slots: [{ clock: 2, text: STAGES[0], kind: 'lost' }, { clock: 3, text: STAGES[1], kind: 'lost' }] },
    { name: '捨てる', useful: false, slots: [{ clock: 3, text: STAGES[0], kind: 'lost' }] },
    full('命令A', 4), full('命令B', 5), full('命令C', 6),
  ];
}
export const clocksOf = (rows: readonly Row[]) => Math.max(...rows.flatMap(row => row.slots.map(slot => slot.clock)));

// n instructions through k stages without a hitch, `width` started a clock.
export const pipelined = (n: number, k: number, width = 1) => k + Math.ceil(n / width) - 1;
