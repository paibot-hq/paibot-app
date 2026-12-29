// The sums of the addressing demos (./addressing.tsx): where a prefix cuts 192.168.1.x (split), and what a home router writes down
// and rewrites (nat).

export const BASE = '192.168.1';
// Machine A's last number: one that a machine can have whatever the prefix.
export const MINE = 21;
// The block of addresses the last number `x` is in when the prefix is /p (24 to 30): its first and last, and how many a machine can have.
export function block(x: number, p: number) {
  const size = 2 ** (32 - p), first = Math.floor(x / size) * size;
  return { size, first, last: first + size - 1, usable: size - 2 };
}
export const bitsOf = (x: number) => Array.from({ length: 8 }, (_, k) => (x >> (7 - k)) & 1);
export const maskOf = (p: number) => 256 - 2 ** (32 - p);

// Two homes, each behind a router of its own; the server is outside both.
export const HOMES = [{ name: '自宅', address: '203.0.113.9' }, { name: '隣の家', address: '203.0.113.77' }] as const;
export const SENDERS = [
  { id: 'pc', name: '自宅のパソコン', home: 0, address: '192.168.1.5' },
  { id: 'phone', name: '自宅のスマホ', home: 0, address: '192.168.1.6' },
  { id: 'next', name: '隣の家のパソコン', home: 1, address: '192.168.1.5' },
] as const;
export type SenderId = typeof SENDERS[number]['id'];
export const INSIDE_PORT = 50000;
const FIRST_PORT = 40001;

export interface Entry { sender: SenderId; port: number }
export type NatEvent = { kind: 'out' | 'back'; sender: SenderId; port: number } | { kind: 'stranger' };
export interface NatState { tables: readonly (readonly Entry[])[]; event: NatEvent | null }
export const NAT_START: NatState = { tables: [[], []], event: null };

// A packet goes out: the router gives it the next free number, or the one it already wrote down for this sender.
export function send(state: NatState, id: SenderId): NatState {
  const { home } = SENDERS.find(s => s.id === id)!, table = state.tables[home];
  const known = table.find(entry => entry.sender === id), port = known?.port ?? FIRST_PORT + table.length;
  return { tables: known ? state.tables : state.tables.map((t, h) => h === home ? [...t, { sender: id, port }] : t), event: { kind: 'out', sender: id, port } };
}
// The server answers the address and number it saw: the router looks the number up.
export function answer(state: NatState): NatState {
  if (state.event?.kind !== 'out') return state;
  const { sender, port } = state.event, table = state.tables[SENDERS.find(s => s.id === sender)!.home];
  const found = table.find(entry => entry.port === port)!;
  return { ...state, event: { kind: 'back', sender: found.sender, port } };
}
// Someone outside sends to a number the router has not given out.
export const STRANGE_PORT = 45000;
export const stranger = (state: NatState): NatState => ({ ...state, event: { kind: 'stranger' } });
