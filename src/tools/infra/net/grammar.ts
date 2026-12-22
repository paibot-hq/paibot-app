// Command lines of the practice routers and switches, read as theirs are: keywords may be cut short while they stay unambiguous, and
// what cannot be read is pointed at. A command is a pattern: words, (one|of|these), [left out], <parameters>.
//   'ip address <ip> <mask> [secondary]'   'switchport trunk allowed vlan (add|remove) <vlans>'
import { parseIp, parseIp6, parseMac, ipText, ip6Text, macText, lengthOf } from './ip.ts';

// What a parameter reads: its value in the form it is written back in, or null.
type Reader = (word: string, range?: [number, number]) => string | null;
const number: Reader = (word, range) => /^\d+$/.test(word) && (!range || (Number(word) >= range[0] && Number(word) <= range[1])) ? String(Number(word)) : null;
const KINDS = ['GigabitEthernet', 'TenGigabitEthernet', 'FastEthernet', 'Port-channel', 'Vlan', 'Loopback'];
const SHORT: Record<string, string> = { GigabitEthernet: 'Gi', TenGigabitEthernet: 'Te', FastEthernet: 'Fa', 'Port-channel': 'Po', Vlan: 'Vl', Loopback: 'Lo' };
export function interfaceName(text: string): string | null {
  const m = /^([a-z][a-z-]*)\s*(\d+(?:\/\d+){0,2}(?:\.\d+)?)$/i.exec(text);
  const kinds = m && KINDS.filter(kind => kind.toLowerCase().startsWith(m[1].toLowerCase()));
  if (!m || kinds!.length !== 1) return null;
  return `${kinds![0]}${m[2]}`;
}
export const shortName = (name: string) => name.replace(/^[A-Za-z-]+/, kind => SHORT[kind] ?? kind);
export function vlanList(text: string): number[] | null {
  const out = new Set<number>();
  for (const part of text.split(',')) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m || Number(m[1]) < 1 || Number(m[2] ?? m[1]) > 4094 || Number(m[2] ?? m[1]) < Number(m[1])) return null;
    for (let id = Number(m[1]); id <= Number(m[2] ?? m[1]); id++) out.add(id);
  }
  return [...out].sort((a, b) => a - b);
}
export function vlanText(ids: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < ids.length;) { let j = i; while (ids[j + 1] === ids[j] + 1) j++; parts.push(j === i ? `${ids[i]}` : j === i + 1 ? `${ids[i]},${ids[j]}` : `${ids[i]}-${ids[j]}`); i = j + 1; }
  return parts.join(',');
}
const READERS: Record<string, Reader> = {
  ip: word => { const ip = parseIp(word); return ip === null ? null : ipText(ip); },
  mask: word => { const ip = parseIp(word); return ip === null || lengthOf(ip) === null ? null : ipText(ip); },
  ip6: word => { const ip = parseIp6(word); return ip === null ? null : ip6Text(ip); },
  prefix6: word => { const [ip, length] = word.split('/'); const value = parseIp6(ip ?? ''); return value === null || !/^\d+$/.test(length ?? '') || Number(length) > 128 ? null : `${ip6Text(value)}/${Number(length)}`; },
  mac: word => { const mac = parseMac(word); return mac && /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i.test(word) ? macText(mac) : null; },
  n: number, vlan: word => number(word, [1, 4094]), vlans: word => { const ids = vlanList(word); return ids && vlanText(ids); },
  length: word => /^\/\d+$/.test(word) && Number(word.slice(1)) <= 32 ? word : null,
  word: word => word, time: word => /^\d+:\d\d:\d\d$/.test(word) ? word : null,
};
const SHOWN: Record<string, string> = { ip: 'A.B.C.D', mask: 'A.B.C.D', ip6: 'X:X:X:X::X', prefix6: 'X:X:X:X::X/<0-128>', mac: 'H.H.H', vlan: '<1-4094>', vlans: 'WORD', length: '/nn', word: 'WORD', line: 'LINE', if: 'INTERFACE', time: 'hh:mm:ss' };

export interface Param { name: string; type: string; range?: [number, number] }
interface Node<C> { words: Map<string, Node<C>>; params: { param: Param; node: Node<C> }[]; command?: C }
export type Values = Record<string, string>;
export interface Match<C> { command: C; text: string; values: Values; words: string[] }
export type Failure = { error: 'invalid'; at: number } | { error: 'incomplete' } | { error: 'ambiguous' };
interface Token { text: string; at: number }
const tokens = (line: string): Token[] => [...line.matchAll(/"[^"]*"|\S+/g)].map(m => ({ text: m[0], at: m.index }));

// The plain sequences a pattern stands for.
function spread(pattern: string): (string | Param)[][] {
  const parts = pattern.match(/<[^>]+>|[()[\]|]|[^\s()[\]|<>]+/g) ?? [];
  let at = 0;
  const sequence = (): (string | Param)[][] => {
    let out: (string | Param)[][] = [[]];
    const all: (string | Param)[][] = [];
    for (; at < parts.length; at++) {
      const part = parts[at];
      if (part === ')' || part === ']') break;
      if (part === '|') { all.push(...out); out = [[]]; continue; }
      let next: (string | Param)[][];
      if (part === '(' || part === '[') { at++; next = sequence(); if (part === '[') next = [...next, []]; }
      else if (part.startsWith('<')) {
        const m = /^<(?:([\w-]+)=)?(\w+)(?::(\d+)-(\d+))?>$/.exec(part)!;
        next = [[{ name: m[1] ?? m[2], type: m[2], ...(m[3] && { range: [Number(m[3]), Number(m[4])] as [number, number] }) }]];
      } else next = [[part]];
      out = out.flatMap(head => next.map(tail => [...head, ...tail]));
    }
    return [...all, ...out];
  };
  return sequence();
}

export class Grammar<C> {
  root: Node<C> = { words: new Map(), params: [] };
  add(pattern: string, command: C) {
    for (const path of spread(pattern)) {
      let node = this.root;
      for (const part of path) {
        if (typeof part === 'string') { if (!node.words.has(part)) node.words.set(part, { words: new Map(), params: [] }); node = node.words.get(part)!; }
        else {
          let entry = node.params.find(p => p.param.type === part.type && p.param.name === part.name && p.param.range?.join() === part.range?.join());
          if (!entry) node.params.push(entry = { param: part, node: { words: new Map(), params: [] } });
          node = entry.node;
        }
      }
      node.command ??= command;
    }
  }
  // `short`: a line that stops early is read as far as it goes (for "no ..."), without a command.
  match(line: string, short = false): (Omit<Match<C>, 'command'> & { command?: C }) | Failure {
    const list = tokens(line);
    const go = (node: Node<C>, i: number): { command?: C; parts: string[]; values: Values } | (Failure & { depth: number }) => {
      if (i >= list.length) return node.command !== undefined || short ? { command: node.command, parts: [], values: {} } : { error: 'incomplete', depth: i };
      const { text, at } = list[i];
      const lower = text.toLowerCase();
      const names = node.words.has(text) ? [text] : [...node.words.keys()].filter(word => word.toLowerCase() === lower);
      const found = names.length ? names : [...node.words.keys()].filter(word => word.toLowerCase().startsWith(lower));
      let worst: Failure & { depth: number } = { error: 'invalid', at: at + (found.length ? 0 : mismatch(node, lower)), depth: i };
      const note = (failure: Failure & { depth: number }) => { if (failure.depth > worst.depth || (worst.depth === failure.depth && worst.error === 'invalid')) worst = failure; };
      if (found.length === 1) {
        const rest = go(node.words.get(found[0])!, i + 1);
        if (!('error' in rest)) return { ...rest, parts: [found[0], ...rest.parts] };
        note(rest);
      }
      for (const { param, node: next } of node.params) {
        let value: string | null, used = 1;
        if (param.type === 'line') { value = line.slice(at).trimEnd(); used = list.length - i; }
        else if (param.type === 'if') {
          value = interfaceName(text);
          if (value === null && list[i + 1] && (value = interfaceName(`${text} ${list[i + 1].text}`)) !== null) used = 2;
        } else value = READERS[param.type](text, param.range);
        if (value === null) continue;
        const rest = go(next, i + used);
        if (!('error' in rest)) return { ...rest, parts: [value, ...rest.parts], values: { ...rest.values, [param.name]: value } };
        note(rest);
      }
      if (found.length > 1 && worst.depth <= i) return { error: 'ambiguous', depth: i };
      return worst;
    };
    const result = go(this.root, 0);
    if ('error' in result) return result.error === 'invalid' ? { error: 'invalid', at: result.at } : { error: result.error };
    return { command: result.command, text: result.parts.join(' '), values: result.values, words: result.parts };
  }
  // What may come at the end of an unfinished line: the words that begin so, and what a parameter there looks like.
  next(line: string): { words: string[]; params: string[]; end: boolean } | null {
    const partial = /\S$/.test(line);
    const list = tokens(line);
    const last = partial ? list.pop()!.text.toLowerCase() : '';
    let nodes = [this.root];
    for (let i = 0; i < list.length; i++) {
      const { text } = list[i], lower = text.toLowerCase(), found: Node<C>[] = [];
      for (const node of nodes) {
        const exact = [...node.words].filter(([word]) => word.toLowerCase() === lower), near = [...node.words].filter(([word]) => word.toLowerCase().startsWith(lower));
        if (exact.length || near.length === 1) { found.push((exact[0] ?? near[0])[1]); continue; }
        for (const { param, node: next } of node.params) {
          if (param.type === 'line') found.push(next);
          else if (param.type === 'if') { if (interfaceName(text)) found.push(next); else if (list[i + 1] && interfaceName(`${text} ${list[i + 1].text}`)) { found.push(next); i++; } }
          else if (READERS[param.type](text, param.range) !== null) found.push(next);
        }
      }
      if (!found.length) return null;
      nodes = found;
    }
    const words = new Set<string>(), params = new Set<string>();
    for (const node of nodes) {
      for (const word of node.words.keys()) if (word.toLowerCase().startsWith(last)) words.add(word);
      if (!last) for (const { param } of node.params) { if (param.type === 'if') for (const kind of KINDS) words.add(kind); else params.add(param.type === 'n' ? `<${param.range?.join('-') ?? '0-4294967295'}>` : SHOWN[param.type]); }
    }
    return { words: [...words].sort((a, b) => a.toLowerCase() < b.toLowerCase() ? -1 : 1), params: [...params], end: !partial && nodes.some(node => node.command !== undefined) };
  }
}
// How far into the word it still looked like something.
function mismatch<C>(node: Node<C>, word: string): number {
  let most = 0;
  for (const name of node.words.keys()) { let n = 0; while (n < word.length && name[n]?.toLowerCase() === word[n]) n++; most = Math.max(most, n); }
  return Math.min(most, word.length - 1);
}
