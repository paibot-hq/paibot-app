// The little computer of architecture/instructions (./instructions.tsx): twelve cells of memory numbered from 1, one register A, and
// instructions of three digits, the hundreds what to do and the rest an address. A run is a list of states, three to an instruction.

export const NAMES = ['HALT', 'LOAD', 'ADD', 'STORE', 'SUB', 'JNZ'] as const;
export const read = (code: number) => ({ op: Math.floor(code / 100), address: code % 100 });
export function assembly(code: number): string {
  const { op, address } = read(code);
  return op === 0 ? 'HALT' : op < NAMES.length ? `${NAMES[op]} ${address}` : '?';
}

export type Phase = 'ready' | 'fetch' | 'decode' | 'execute';
export interface Machine {
  phase: Phase; pc: number; ir: number | null; a: number; memory: readonly number[];
  at: number;                  // the address the instruction came from
  touched: number | null;      // the cell read or written by this step
  wrote: boolean; jumped: boolean; halted: boolean;
}
export function run(memory: readonly number[], most = 60): Machine[] {
  let now: Machine = { phase: 'ready', pc: 1, ir: null, a: 0, memory, at: 1, touched: null, wrote: false, jumped: false, halted: false };
  const states = [now];
  for (let n = 0; n < most && !now.halted; n++) {
    const code = now.memory[now.pc - 1];
    now = { ...now, phase: 'fetch', at: now.pc, ir: code, pc: now.pc + 1, touched: null, wrote: false, jumped: false };
    states.push(now);
    now = { ...now, phase: 'decode' };
    states.push(now);
    const { op, address } = read(code), value = now.memory[address - 1];
    now = { ...now, phase: 'execute', touched: op >= 1 && op <= 4 ? address : null };
    if (op === 1) now = { ...now, a: value };
    else if (op === 2) now = { ...now, a: now.a + value };
    else if (op === 3) { const { a } = now; now = { ...now, wrote: true, memory: now.memory.map((x, i) => i === address - 1 ? a : x) }; }
    else if (op === 4) now = { ...now, a: now.a - value };
    else if (op === 5) { if (now.a !== 0) now = { ...now, pc: address, jumped: true }; }
    else now = { ...now, halted: true };
    states.push(now);
  }
  return states;
}

// `data`: what the cells that are not meant as instructions are for.
export interface Preset { label: string; memory: readonly number[]; data: Readonly<Record<number, string>> }
export const PRESETS: readonly Preset[] = [
  { label: '足し算', memory: [108, 209, 310, 0, 0, 0, 0, 108, 72, 0, 0, 0], data: { 8: '値段', 9: '送料', 10: '合計' } },
  { label: 'くり返し', memory: [110, 209, 310, 111, 412, 311, 501, 0, 5, 0, 3, 1], data: { 9: '足す数', 10: '合計', 11: '残り回数', 12: '引く数' } },
  { label: '止め忘れ', memory: [104, 205, 306, 108, 72, 0, 0, 0, 0, 0, 0, 0], data: { 4: '値段', 5: '送料', 6: '合計' } },
];

// Which cell an operand means, by the way it is given: the cells looked at in turn, and the value got.
export const MODES = [
  { value: 'immediate', label: '即値' }, { value: 'direct', label: '直接' }, { value: 'indirect', label: '間接' },
  { value: 'indexed', label: '指標' }, { value: 'relative', label: '相対' },
] as const;
export type Mode = (typeof MODES)[number]['value'];
export const CELLS = [7, 10, 4, 12, 9, 3, 11, 8, 2, 5, 1, 6] as const;
export const PC = 3;
export interface Resolved { address: number | null; value: number; looked: number[] }
export function resolve(mode: Mode, operand: number, x: number, cells: readonly number[] = CELLS, pc = PC): Resolved {
  if (mode === 'immediate') return { address: null, value: operand, looked: [] };
  if (mode === 'indirect') { const address = cells[operand - 1]; return { address, value: cells[address - 1], looked: [operand, address] }; }
  const address = operand + (mode === 'indexed' ? x : mode === 'relative' ? pc : 0);
  return { address, value: cells[address - 1], looked: [address] };
}
