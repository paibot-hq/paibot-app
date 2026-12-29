// The little theatre behind databases/sql-definitions' demos (./sql-definitions.tsx): what its constraints refuse, and what a view
// shows after a change. The tests (../../databases-sql-definitions-demos.test.mjs) run the same statements on SQLite.

export interface Member { id: number; name: string }
export interface Booking { id: number; seat: string; member: number | null; price: number }
export const MEMBERS: readonly Member[] = [{ id: 1, name: '林' }, { id: 2, name: '原' }, { id: 3, name: '辻' }];
export const BOOKINGS: readonly Booking[] = [{ id: 101, seat: 'A1', member: 1, price: 3000 }, { id: 102, seat: 'A2', member: 2, price: 3000 }, { id: 103, seat: 'B1', member: 1, price: 2500 }];

// guard: rows to try, and the constraints that stop them.
export type Constraint = 'pk' | 'unique' | 'fk' | 'check' | 'notNull';
export const CONSTRAINTS: readonly Constraint[] = ['unique', 'pk', 'fk', 'check', 'notNull'];
export const TRIES = [
  { name: '席 A1 をもう1つ', row: { id: 104, seat: 'A1', member: 3, price: 3000 } },
  { name: '予約番号 101 を再び', row: { id: 101, seat: 'C1', member: 3, price: 3000 } },
  { name: 'いない会員 9', row: { id: 105, seat: 'C2', member: 9, price: 3000 } },
  { name: '料金 −500 円', row: { id: 106, seat: 'C3', member: 2, price: -500 } },
  { name: '会員が空', row: { id: 107, seat: 'C4', member: null, price: 3000 } },
  { name: '正しい予約', row: { id: 108, seat: 'C5', member: 3, price: 3000 } },
] as const satisfies readonly { name: string; row: Booking }[];

// Whether a row breaks a constraint beside the others of its table.
const breaks: Record<Constraint, (row: Booking, others: readonly Booking[]) => boolean> = {
  pk: (row, others) => others.some(other => other.id === row.id),
  unique: (row, others) => others.some(other => other.seat === row.seat),
  fk: row => row.member !== null && !MEMBERS.some(member => member.id === row.member),
  check: row => row.price < 0,
  notNull: row => row.member === null,
};
export const violated = (row: Booking, table: readonly Booking[], on: readonly Constraint[]) => CONSTRAINTS.filter(c => on.includes(c) && breaks[c](row, table));
// The rows already in the table that break a constraint: while there are any, it cannot be put on.
export const offenders = (table: readonly Booking[], c: Constraint) => table.map((row, i) => breaks[c](row, table.filter((_, j) => j !== i)));

// window: the view is worked out from the tables each time, the copy was made once.
export interface Theatre { members: readonly Member[]; bookings: readonly Booking[] }
export const START: Theatre = { members: MEMBERS, bookings: BOOKINGS };
export const reception = ({ members, bookings }: Theatre) => bookings.map(b => [b.seat, members.find(m => m.id === b.member)?.name ?? ''] as const);

export type Change = 'insert' | 'seat' | 'rename' | 'cancel';
export const CHANGES: readonly Change[] = ['insert', 'seat', 'rename', 'cancel'];
export function changeSql(change: Change, noWhere: boolean): string {
  const where = (text: string) => noWhere ? ';' : `\nWHERE ${text};`;
  switch (change) {
    case 'insert': return "INSERT INTO bookings\nVALUES (104, 'C1', 3, 3000);";
    case 'seat': return `UPDATE bookings\nSET seat = 'B2'${where("seat = 'B1'")}`;
    case 'rename': return `UPDATE members\nSET name = '森'${where('id = 1')}`;
    case 'cancel': return `DELETE FROM bookings${where('id = 102')}`;
  }
}
// What the statement does: the tables after it and the rows it changed, or the constraint that stopped it (then nothing changes).
export function apply(now: Theatre, change: Change, noWhere: boolean): { theatre: Theatre; changed: number; error: 'pk' | 'unique' | null } {
  const { members, bookings } = now;
  const done = (theatre: Theatre, changed: number) => ({ theatre, changed, error: null });
  const stopped = (error: 'pk' | 'unique') => ({ theatre: now, changed: 0, error });
  switch (change) {
    case 'insert': {
      const row: Booking = { id: 104, seat: 'C1', member: 3, price: 3000 };
      return bookings.some(b => b.id === row.id) ? stopped('pk') : done({ members, bookings: [...bookings, row] }, 1);
    }
    case 'seat': {
      const hit = (b: Booking) => noWhere || b.seat === 'B1', changed = bookings.filter(hit).length;
      const next = bookings.map(b => hit(b) ? { ...b, seat: 'B2' } : b);
      return new Set(next.map(b => b.seat)).size < next.length ? stopped('unique') : done({ members, bookings: next }, changed);
    }
    case 'rename': return done({ members: members.map(m => noWhere || m.id === 1 ? { ...m, name: '森' } : m), bookings }, noWhere ? members.length : 1);
    case 'cancel': {
      const next = bookings.filter(b => !noWhere && b.id !== 102);
      return done({ members, bookings: next }, bookings.length - next.length);
    }
  }
}
