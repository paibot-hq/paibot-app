// The runs of the transaction demos (./transactions.tsx): what each press of "one step of A / of B" does.

export type Who = 'A' | 'B';
export const other = (who: Who): Who => who === 'A' ? 'B' : 'A';

// interleave: A buys three seats and B two. Each reads the number of seats left, subtracts, and writes the result back.
export const SEATS = 10;
export const BUYS: Record<Who, number> = { A: 3, B: 2 };
export const RIGHT = SEATS - BUYS.A - BUYS.B;
export interface Seats {
  left: number;                       // what the database holds
  step: Record<Who, number>;          // how many steps of `plan` each has done
  read: Record<Who, number | null>;   // what each read
  lock: Who | null;                   // who holds the lock on the row
  waiting: Who | null;                // who was just told to wait
  log: { who: Who; text: string; wait?: boolean }[];
  last: string;
}
export const plan = (locked: boolean) => locked ? ['lock', 'read', 'write', 'commit'] as const : ['read', 'write', 'commit'] as const;
export const seatsStart: Seats = { left: SEATS, step: { A: 0, B: 0 }, read: { A: null, B: null }, lock: null, waiting: null, log: [], last: '' };

export function seatsStep(s: Seats, who: Who, locked: boolean): Seats {
  const action = plan(locked)[s.step[who]];
  if (!action) return s;
  if (action === 'lock' && s.lock === other(who)) {
    const last = `${who}は待ちます。${other(who)}がロックを放すまで、読むことも書くこともできません。`;
    // Waiting again and again is one line of the log.
    return { ...s, waiting: who, last, log: s.log.at(-1)?.wait ? s.log : [...s.log, { who, text: '待つ', wait: true }] };
  }
  const next: Seats = { ...s, waiting: null, step: { ...s.step, [who]: s.step[who] + 1 }, log: [...s.log] };
  const say = (text: string, last: string) => { next.log.push({ who, text }); next.last = last; };
  if (action === 'lock') { next.lock = who; say('ロックを取る', `${who}が残席の行にロックをかけました。`); }
  else if (action === 'read') { next.read = { ...s.read, [who]: s.left }; say(`読む：${s.left}`, `${who}は残席を読みました。手元のメモは ${s.left} です。`); }
  else if (action === 'write') {
    next.left = s.read[who]! - BUYS[who];
    say(`書く：${next.left}`, `${who}は手元の ${s.read[who]} から ${BUYS[who]} を引いて、${next.left} と書きました。`);
  } else { if (locked) next.lock = null; say('確定', locked ? `${who}の購入が確定し、ロックを放しました。` : `${who}の購入が確定しました。`); }
  return next;
}
export const seatsDone = (s: Seats, locked: boolean) => s.step.A === plan(locked).length && s.step.B === plan(locked).length;

// Everything that can come of it, over all the orders in which A and B can go.
export function seatsOutcomes(locked: boolean): number[] {
  const out = new Set<number>(), seen = new Set<string>(), todo = [seatsStart];
  while (todo.length) {
    const s = todo.pop()!, key = JSON.stringify([s.left, s.step, s.read, s.lock]);
    if (seen.has(key)) continue;
    seen.add(key);
    if (seatsDone(s, locked)) out.add(s.left);
    for (const who of ['A', 'B'] as const) if (s.step[who] < plan(locked).length) todo.push(seatsStep(s, who, locked));
  }
  return [...out].sort((a, b) => a - b);
}

// deadlock: A and B each lock two things and hold them to the end.
export type Thing = '座席' | '駐車場';
export const ORDERS = { crossed: { A: ['座席', '駐車場'], B: ['駐車場', '座席'] }, same: { A: ['座席', '駐車場'], B: ['座席', '駐車場'] } } as const satisfies Record<string, Record<Who, readonly Thing[]>>;
export type Order = keyof typeof ORDERS;
export interface Locks { step: Record<Who, number>; holder: Record<Thing, Who | null>; waits: Record<Who, boolean>; waited: boolean; undone: number; last: string }
export const locksStart: Locks = { step: { A: 0, B: 0 }, holder: { 座席: null, 駐車場: null }, waits: { A: false, B: false }, waited: false, undone: 0, last: '' };
export const isDeadlock = (s: Locks) => s.waits.A && s.waits.B;
export const finished = (s: Locks, who: Who) => s.step[who] === 3;
// Still held up: once the other has finished, the lock is free and the next step takes it.
export const isBlocked = (s: Locks, who: Who) => s.waits[who] && !finished(s, other(who));

export function locksStep(s: Locks, who: Who, order: Order): Locks {
  if (finished(s, who)) return s;
  const wants = ORDERS[order][who][s.step[who]] as Thing | undefined;
  if (!wants) {
    const holder = { ...s.holder };
    for (const thing of ['座席', '駐車場'] as const) if (holder[thing] === who) holder[thing] = null;
    return { ...s, step: { ...s.step, [who]: 3 }, holder, waits: { ...s.waits, [who]: false }, last: `${who}は2つともそろったので予約を確定し、ロックを放しました。${s.waits[other(who)] ? `待っていた${other(who)}は、先へ進めます。` : ''}` };
  }
  if (s.holder[wants] === other(who)) {
    const next = { ...s, waits: { ...s.waits, [who]: true }, waited: true };
    return { ...next, last: isDeadlock(next) ? 'AはBを、BはAを待っています。待っていても、もう永久に終わりません。' : `${wants}は${other(who)}がロック中なので、${who}は待ちます。` };
  }
  return { ...s, step: { ...s.step, [who]: s.step[who] + 1 }, holder: { ...s.holder, [wants]: who }, waits: { ...s.waits, [who]: false }, last: `${who}が${wants}のロックを取りました。` };
}
// The database's way out: undo one of them, which gives its locks back; it starts over.
export function rollBack(s: Locks, who: Who): Locks {
  const holder = { ...s.holder };
  for (const thing of ['座席', '駐車場'] as const) if (holder[thing] === who) holder[thing] = null;
  return { step: { ...s.step, [who]: 0 }, holder, waits: { A: false, B: false }, waited: true, undone: s.undone + 1, last: `${who}を取り消して、ロックを放させました。${other(who)}は先へ進めます。${who}は最初からやり直しです。` };
}
