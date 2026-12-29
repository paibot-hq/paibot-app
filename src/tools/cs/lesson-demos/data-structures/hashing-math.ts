// The runs of the hashing demos (./hashing.tsx): a table of shelves numbered from 0, a key's own shelf being key mod the number of
// shelves. Open addressing goes on to the next shelf (after the last, the first).

export const SHELVES = 7;
export const KEYS = [15, 22, 10, 8, 30];
export const GONE = 22;
export const WANTED = 8;

export const home = (key: number, m: number = SHELVES) => key % m;

// A shelf of the open table: a key, empty (null) or the mark left by a removed key.
export type Slot = number | null | 'removed';
export interface HashState {
  slots: Slot[]; chains: number[][];
  key: number | null; at: number | null; // the shelf being looked at
  depth: number; // in a chain: which one is being looked at, from 0
  looked: number; // keys looked at for this key
  what: 'start' | 'full' | 'put' | 'appended' | 'other' | 'found' | 'missing' | 'removed' | 'passed';
}
export type Method = 'open' | 'chain';
export type Task = 'insert' | 'search' | 'removed';

const empty = (m: number): HashState => ({ slots: Array<Slot>(m).fill(null), chains: Array.from({ length: m }, () => []), key: null, at: null, depth: 0, looked: 0, what: 'start' });

function insert(states: HashState[], key: number, method: Method) {
  let s = states[states.length - 1];
  const m = s.slots.length;
  if (method === 'chain') {
    const at = home(key, m);
    states.push({ ...s, chains: s.chains.map((chain, i) => i === at ? [...chain, key] : chain), key, at, depth: s.chains[at].length, looked: s.chains[at].length, what: s.chains[at].length ? 'appended' : 'put' });
    return;
  }
  for (let i = 0, at = home(key, m); i < m; i++, at = (at + 1) % m) {
    if (typeof s.slots[at] !== 'number') { states.push({ ...s, slots: s.slots.map((x, k) => k === at ? key : x), key, at, looked: i, what: 'put' }); return; }
    s = { ...s, key, at, looked: i + 1, what: 'full' };
    states.push(s);
  }
}

function search(states: HashState[], key: number, method: Method) {
  const s = states[states.length - 1], m = s.slots.length;
  if (method === 'chain') {
    const at = home(key, m), chain = s.chains[at];
    for (let depth = 0; depth < chain.length; depth++) {
      states.push({ ...s, key, at, depth, looked: depth + 1, what: chain[depth] === key ? 'found' : 'other' });
      if (chain[depth] === key) return;
    }
    states.push({ ...s, key, at, depth: chain.length, looked: chain.length, what: 'missing' });
    return;
  }
  let looked = 0;
  for (let i = 0, at = home(key, m); i < m; i++, at = (at + 1) % m) {
    const slot = s.slots[at];
    if (slot === null) { states.push({ ...s, key, at, looked, what: 'missing' }); return; }
    if (slot === 'removed') { states.push({ ...s, key, at, looked, what: 'passed' }); continue; }
    looked++;
    states.push({ ...s, key, at, looked, what: slot === key ? 'found' : 'other' });
    if (slot === key) return;
  }
  states.push({ ...s, key, at: null, looked, what: 'missing' });
}

// insert: the five keys, one after another. search: WANTED in the full table. removed: GONE taken out (its shelf emptied, or
// marked with `mark`), then WANTED looked for.
export function hashTrace(method: Method, task: Task, mark = false): HashState[] {
  const states = [empty(SHELVES)];
  for (const key of KEYS) insert(states, key, method);
  if (task === 'insert') return states;
  const table = { ...states[states.length - 1], key: null, at: null, depth: 0, looked: 0, what: 'start' as const };
  const out: HashState[] = [table];
  if (task === 'removed') {
    const at = method === 'open' ? table.slots.indexOf(GONE) : home(GONE);
    out.push({ ...table, slots: method === 'open' ? table.slots.map(x => x === GONE ? (mark ? 'removed' : null) : x) : table.slots,
      chains: method === 'chain' ? table.chains.map(chain => chain.filter(x => x !== GONE)) : table.chains, key: GONE, at, what: 'removed' });
  }
  search(out, WANTED, method);
  return out;
}

// Tables filled at random: which shelves are taken, and by a key of another shelf; and how many keys a search for one that is
// there looks at on average, over the keys of `tables` tables.
export const CROWD = 100;
function randoms(seed: number) {
  let x = seed;
  return () => (x = (x * 48271) % 2147483647);
}
export function crowdTable(n: number, m: number = CROWD, seed = 2026): ('own' | 'moved' | null)[] {
  const next = randoms(seed), table: ('own' | 'moved' | null)[] = Array(m).fill(null);
  for (let k = 0; k < n; k++) {
    const own = next() % m;
    let at = own;
    while (table[at]) at = (at + 1) % m;
    table[at] = at === own ? 'own' : 'moved';
  }
  return table;
}
export function averageLooks(n: number, m: number = CROWD, tables = 200) {
  const next = randoms(91);
  let open = 0, chain = 0;
  for (let t = 0; t < tables; t++) {
    const taken = Array<boolean>(m).fill(false), lengths = Array<number>(m).fill(0);
    for (let k = 0; k < n; k++) {
      let at = next() % m;
      chain += ++lengths[at];
      open++;
      while (taken[at]) { at = (at + 1) % m; open++; }
      taken[at] = true;
    }
  }
  return { open: open / (n * tables), chain: chain / (n * tables) };
}
