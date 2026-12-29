// The runs of the concurrency demos (./concurrency.tsx): two workers whose steps interleave as the reader presses, over one shared
// balance (race) or over two locks (deadlock). A press is 0 or 1, the worker who takes the next step.

export type Who = 0 | 1;
export const START = 10000;
export const ADDS = [1000, 2000] as const;
export const FREE_STEPS = ['読む', '足す', '書く'] as const;
export const LOCK_STEPS = ['鍵を取る', ...FREE_STEPS, '鍵を返す'] as const;

export interface RaceState {
  pc: [number, number]; note: [number | null, number | null]; balance: number; holder: Who | null;
  // What the last press did: which worker, which of its steps, or a wait for the lock.
  last: { who: Who; step: string; blocked: boolean } | null;
}
export const raceSteps = (locked: boolean): readonly string[] => locked ? LOCK_STEPS : FREE_STEPS;
export const raceStart = (): RaceState => ({ pc: [0, 0], note: [null, null], balance: START, holder: null, last: null });
export const raceDone = (s: RaceState, locked: boolean) => s.pc.every(pc => pc === raceSteps(locked).length);

export function racePress(s: RaceState, who: Who, locked: boolean): RaceState {
  const steps = raceSteps(locked), step = steps[s.pc[who]];
  if (step === undefined) return s;
  if (step === '鍵を取る' && s.holder !== null) return { ...s, last: { who, step, blocked: true } };
  const pc: [number, number] = [...s.pc], note: [number | null, number | null] = [...s.note];
  let { balance, holder } = s;
  pc[who]++;
  if (step === '鍵を取る') holder = who;
  else if (step === '読む') note[who] = balance;
  else if (step === '足す') note[who] = (note[who] ?? 0) + ADDS[who];
  else if (step === '書く') balance = note[who] ?? balance;
  else holder = null;
  return { pc, note, balance, holder, last: { who, step, blocked: false } };
}

// Every order the steps can come in (a worker who would only wait is not counted), by the balance it ends with.
export function raceOutcomes(locked: boolean): { balance: number; orders: number }[] {
  const found = new Map<number, number>();
  const walk = (s: RaceState) => {
    if (raceDone(s, locked)) { found.set(s.balance, (found.get(s.balance) ?? 0) + 1); return; }
    for (const who of [0, 1] as const) {
      const next = racePress(s, who, locked);
      if (next !== s && !next.last?.blocked) walk(next);
    }
  };
  walk(raceStart());
  return [...found].map(([balance, orders]) => ({ balance, orders })).sort((a, b) => b.balance - a.balance);
}

export type LockName = 'A' | 'B';
export type LockOrder = 'own' | 'same';
// Worker 0 moves money from A to B, worker 1 from B to A. "own": each takes the lock of the account it draws from first.
export const lockOrder = (order: LockOrder, who: Who): readonly [LockName, LockName] => order === 'own' && who === 1 ? ['B', 'A'] : ['A', 'B'];
export interface LockState { pc: [number, number]; holder: Record<LockName, Who | null>; waits: [LockName | null, LockName | null]; last: { who: Who; blocked: boolean; pc: number } | null }
// pc: 0 takes the first lock, 1 the second, 2 moves the money and gives both back, 3 is done.
export const LOCK_DONE = 3;
export const lockStart = (): LockState => ({ pc: [0, 0], holder: { A: null, B: null }, waits: [null, null], last: null });
export const stuck = (s: LockState) => s.waits[0] !== null && s.waits[1] !== null;

export function lockPress(s: LockState, who: Who, order: LockOrder): LockState {
  const at = s.pc[who];
  if (at === LOCK_DONE) return s;
  const pc: [number, number] = [...s.pc], waits: [LockName | null, LockName | null] = [...s.waits], holder = { ...s.holder };
  if (at < 2) {
    const wanted = lockOrder(order, who)[at];
    if (holder[wanted] !== null) { waits[who] = wanted; return { pc, holder, waits, last: { who, blocked: true, pc: at } }; }
    holder[wanted] = who;
    waits[who] = null;
  } else {
    holder.A = holder.A === who ? null : holder.A;
    holder.B = holder.B === who ? null : holder.B;
    // The lock is free again: the other may press on.
    waits[1 - who] = null;
  }
  pc[who]++;
  return { pc, holder, waits, last: { who, blocked: false, pc: at } };
}

// Whether some order of presses ends with both waiting for each other.
export function canDeadlock(order: LockOrder): boolean {
  const seen = new Set<string>();
  const walk = (s: LockState): boolean => {
    const key = JSON.stringify([s.pc, s.holder, s.waits]);
    if (seen.has(key)) return false;
    seen.add(key);
    return stuck(s) || ([0, 1] as const).some(who => walk(lockPress(s, who, order)));
  };
  return walk(lockStart());
}
