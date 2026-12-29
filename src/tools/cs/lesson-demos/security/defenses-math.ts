// The logic of the defenses demos (./defenses.tsx). firewall: the first rule that matches decides. layers: which of three measures
// stops an attempt on a shop's search page, and how far it gets.

export type Action = 'pass' | 'drop';
export interface Rule { from: string | null; to: string | null; action: Action; text: string }
export interface Packet { from: string; to: string; name: string; want: Action }

export const PACKETS: readonly Packet[] = [
  { from: '客', to: '443', name: '客→443', want: 'pass' },
  { from: '迷惑', to: '443', name: '迷惑→443', want: 'drop' },
  { from: '社員', to: '22', name: '社員→22', want: 'pass' },
  { from: '外', to: '22', name: '外→22', want: 'drop' },
  { from: '外', to: 'DB', name: '外→DB', want: 'drop' },
];

const WEB: Rule = { from: null, to: '443', action: 'pass', text: 'だれでも→443' };
const STAFF: Rule = { from: '社員', to: '22', action: 'pass', text: '社員→22' };
const BLOCK: Rule = { from: '迷惑', to: null, action: 'drop', text: '迷惑→すべて' };
export type Place = 'last' | 'first';
export const rulesOf = (place: Place): Rule[] => place === 'first' ? [BLOCK, WEB, STAFF] : [WEB, STAFF, BLOCK];

export const matches = (rule: Rule, packet: Packet) => (rule.from === null || rule.from === packet.from) && (rule.to === null || rule.to === packet.to);
// The rows read for a packet (0-based), up to the one that decides; `by` is that row, or null when the rest rule does.
export function decide(rules: readonly Rule[], rest: Action, packet: Packet): { by: number | null; action: Action } {
  const by = rules.findIndex(rule => matches(rule, packet));
  return by < 0 ? { by: null, action: rest } : { by, action: rules[by].action };
}

export type Measure = 'waf' | 'bind' | 'least';
export type Reach = 'none' | 'items' | 'all';
export const ATTEMPTS = ['known', 'novel', 'stolen'] as const;
export type Attempt = typeof ATTEMPTS[number];
// What an attempt reaches: a crafted input is stopped by the placeholder whatever its shape, by the WAF only in a shape it knows; a
// leaked password goes round both. What is left reaches what the page's own account may do.
export function outcome(attempt: Attempt, on: Record<Measure, boolean>): { by: 'waf' | 'bind' | null; reach: Reach } {
  if (attempt === 'known' && on.waf) return { by: 'waf', reach: 'none' };
  if (attempt !== 'stolen' && on.bind) return { by: 'bind', reach: 'none' };
  return { by: null, reach: on.least ? 'items' : 'all' };
}
