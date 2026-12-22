// The runs of the input/output demos (./io.tsx). wait: four pieces of data read by asking, by interrupts and by DMA, as bars of a
// time chart. interrupt: a small program that a key press breaks into, one instruction at a time.

export type Method = 'ask' | 'interrupt' | 'dma';
export const PIECES = 4, COPY = 1, HANDLER = 2, SETUP = 1;
export interface Bar { from: number; to: number; kind: 'own' | 'care' | 'device' | 'dma' }
export interface WaitRun { cpu: Bar[]; device: Bar[]; dma: Bar[]; end: number; own: number; interrupts: number }

// `slow`: how long the device takes to get one piece ready.
export function waitRun(method: Method, slow: number): WaitRun {
  const cpu: Bar[] = [], device: Bar[] = [], dma: Bar[] = [];
  let t = 0, own = 0;
  if (method === 'dma') { cpu.push({ from: 0, to: SETUP, kind: 'care' }); t = SETUP; }
  const start = t;
  for (let k = 0; k < PIECES; k++) {
    device.push({ from: t, to: t + slow, kind: 'device' });
    if (method === 'ask') cpu.push({ from: t, to: t + slow + COPY, kind: 'care' });
    if (method === 'interrupt') { cpu.push({ from: t, to: t + slow, kind: 'own' }, { from: t + slow, to: t + slow + HANDLER, kind: 'care' }); own += slow; }
    if (method === 'dma') dma.push({ from: t + slow, to: t + slow + COPY, kind: 'dma' });
    t += slow + (method === 'interrupt' ? HANDLER : COPY);
  }
  if (method === 'dma') { cpu.push({ from: start, to: t, kind: 'own' }, { from: t, to: t + HANDLER, kind: 'care' }); own = t - start; t += HANDLER; }
  return { cpu, device, dma, end: t, own, interrupts: method === 'ask' ? 0 : method === 'dma' ? 1 : PIECES };
}

// interrupt: lines 1-5 are the main program, 6-8 what runs when a key is pressed. Both use the register R1.
export const PROGRAM = [
  'R1 ← 0', 'R1 ← R1 ＋ 10', 'R1 ← R1 ＋ 20', 'R1 ← R1 ＋ 30', 'R1 を表示する',
  'キーの番号を R1 に入れる', 'R1 を入力欄へ送る', '元の場所へ戻る',
].join('\n');
export const LAST = 5, HANDLER_AT = 6, KEY = 65, EXPECTED = 60;
const ADDS: Record<number, number> = { 2: 10, 3: 20, 4: 30 };

// `at`: the line to run next (null when the main program has ended). `saved`: what was put aside when the interrupt was taken.
export interface CpuState { at: number | null; r1: number | null; saved: { at: number; r1: number | null } | null; pending: boolean; keys: number; shown: number | null; did: 'start' | 'ran' | 'taken' | 'back' | 'pressed'; line: number | null }
export const START: CpuState = { at: 1, r1: null, saved: null, pending: false, keys: 0, shown: null, did: 'start', line: null };

export const press = (s: CpuState): CpuState => s.at === null || s.pending ? s : { ...s, pending: true, did: 'pressed', line: null };

// One step: take a waiting interrupt (only between two instructions of the main program), or run one instruction.
export function step(s: CpuState, keepRegister: boolean): CpuState {
  if (s.at === null) return s;
  if (s.pending && !s.saved) return { ...s, pending: false, saved: { at: s.at, r1: keepRegister ? s.r1 : null }, at: HANDLER_AT, did: 'taken', line: null };
  const line = s.at, next: CpuState = { ...s, at: line + 1, did: 'ran', line };
  if (line === 1) next.r1 = 0;
  else if (ADDS[line]) next.r1 = (s.r1 ?? 0) + ADDS[line];
  else if (line === LAST) { next.shown = s.r1; next.at = null; }
  else if (line === HANDLER_AT) next.r1 = KEY;
  else if (line === HANDLER_AT + 1) next.keys = s.keys + 1;
  else if (line === HANDLER_AT + 2 && s.saved) return { ...next, at: s.saved.at, r1: keepRegister ? s.saved.r1 : s.r1, saved: null, did: 'back' };
  return next;
}
