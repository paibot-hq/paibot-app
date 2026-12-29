// The runs of the routing-lan demos (./routing-lan.tsx): a packet handed on by each machine's own table, and a switch that learns.

export type Place = 'PC' | 'R1' | 'R2' | 'R3' | 'R4' | 'A' | 'B' | 'C';
export interface Route { net: string; len: number; via: Place | null } // via null: on the machine's own network, handed over directly
export type Tables = Readonly<Record<string, readonly Route[]>>;

const net = (text: string, via: Place | null): Route => { const [address, len] = text.split('/'); return { net: address, len: Number(len), via }; };
export const TABLES: Tables = {
  PC: [net('192.0.2.0/24', null), net('0.0.0.0/0', 'R1')],
  R1: [net('192.0.2.0/24', null), net('198.51.100.0/24', 'R2'), net('198.51.100.128/25', 'R3'), net('0.0.0.0/0', 'R2')],
  R2: [net('192.0.2.0/24', 'R1'), net('198.51.100.0/25', null), net('198.51.100.128/25', 'R3'), net('203.0.113.0/24', 'R4')],
  R3: [net('198.51.100.128/25', null), net('0.0.0.0/0', 'R1')],
  R4: [net('203.0.113.0/24', null), net('0.0.0.0/0', 'R2')],
};
export const SERVERS: Readonly<Record<string, Place>> = { '198.51.100.7': 'A', '198.51.100.200': 'B', '203.0.113.9': 'C' };
export const TTL = 5;

export const without = (tables: Tables, at: Place, text: string): Tables => ({ ...tables, [at]: tables[at].filter(route => `${route.net}/${route.len}` !== text) });

const number = (ip: string) => ip.split('.').reduce((sum, part) => sum * 256 + Number(part), 0);
export const matches = (route: Route, ip: string) => Math.floor(number(ip) / 2 ** (32 - route.len)) === Math.floor(number(route.net) / 2 ** (32 - route.len));
// The longest match: of the rows the address fits, the one with the longest prefix.
export const choose = (routes: readonly Route[], ip: string) => routes.filter(route => matches(route, ip)).sort((a, b) => b.len - a.len)[0] ?? null;

export interface HopState { at: Place; ttl: number; fits: number; route: Route | null; next: Place | null; result: 'going' | 'delivered' | 'noroute' | 'expired' }
export function hops(tables: Tables, ip: string): HopState[] {
  const states: HopState[] = [];
  let at: Place = 'PC', ttl = TTL;
  for (;;) {
    if (at !== 'PC') ttl--; // a router takes one off before it hands the packet on
    if (ttl === 0) { states.push({ at, ttl, fits: 0, route: null, next: null, result: 'expired' }); return states; }
    const route = choose(tables[at], ip), fits = tables[at].filter(r => matches(r, ip)).length;
    if (!route) { states.push({ at, ttl, fits, route, next: null, result: 'noroute' }); return states; }
    const next: Place = route.via ?? SERVERS[ip];
    states.push({ at, ttl, fits, route, next, result: 'going' });
    if (route.via === null) { states.push({ at: next, ttl, fits: 0, route: null, next: null, result: 'delivered' }); return states; }
    at = next;
  }
}

// A switch (or a hub) with one host on each port.
export const HOSTS = ['A', 'B', 'C', 'D'] as const;
export type Host = typeof HOSTS[number];
export type Target = Host | 'all';
export type Box = 'switch' | 'hub';
export interface LanState { table: readonly Host[]; sent: number; extra: number; last: { from: Host; to: Target; got: readonly Host[]; how: 'flood' | 'direct' | 'broadcast' | 'hub'; learned: boolean } | null }
export const EMPTY: LanState = { table: [], sent: 0, extra: 0, last: null };
export function send(s: LanState, box: Box, from: Host, to: Target): LanState {
  const others = HOSTS.filter(host => host !== from);
  const learned = box === 'switch' && !s.table.includes(from);
  const table = learned ? [...s.table, from] : s.table;
  const direct = box === 'switch' && to !== 'all' && table.includes(to);
  const got = direct ? [to] : others;
  const how = to === 'all' ? 'broadcast' : box === 'hub' ? 'hub' : direct ? 'direct' : 'flood';
  return { table, sent: s.sent + 1, extra: s.extra + (to === 'all' ? 0 : got.filter(host => host !== to).length), last: { from, to, got, how, learned } };
}
