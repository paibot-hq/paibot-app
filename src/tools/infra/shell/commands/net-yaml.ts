// /etc/netplan/*.yaml: a small YAML reader that knows where each value stands, and netplan's own checks, so that a mistake is
// reported the way netplan does (file:line:column, the line, a caret).
import { isIp } from '../state.ts';

type Entry = { key: string; value: Node; line: number; col: number };
type Node = { line: number; col: number } & ({ kind: 'map'; entries: Entry[] } | { kind: 'seq'; items: Node[] } | { kind: 'scalar'; value: string | null });
export class YamlError extends Error {}

class Reader {
  file: string; raw: string[]; lines: { n: number; indent: number; text: string }[] = []; at = 0;
  constructor(file: string, text: string) {
    this.file = file; this.raw = text.replace(/\n$/, '').split('\n');
    this.raw.forEach((line, i) => {
      const clean = line.replace(/^((?:[^'"#]|"[^"]*"|'[^']*'|(?<!\s)#)*?)(?:^|\s+)#.*$/, '$1').trimEnd();
      if (clean.trim() === '' || clean === '---') return;
      const tab = /^ *\t/.exec(clean);
      if (tab) throw this.fault('Invalid YAML: tabs are not allowed for indent:', i + 1, tab[0].length);
      this.lines.push({ n: i + 1, indent: clean.length - clean.trimStart().length, text: clean });
    });
  }
  fault(message: string, line: number, col: number) { return new YamlError(`${this.file}:${line}:${col}: ${message}\n${this.raw[line - 1] ?? '\n'}\n${' '.repeat(col - 1)}^`); }
  bad(message: string, node: { line: number; col: number }) { return this.fault(`Error in network definition: ${message}`, node.line, node.col); }

  read(): Node {
    if (!this.lines.length) return { kind: 'map', entries: [], line: 1, col: 1 };
    const node = this.block(this.lines[0].indent);
    const rest = this.lines[this.at];
    if (rest) throw this.fault('Invalid YAML: inconsistent indentation:', rest.n, rest.indent + 1);
    return node;
  }
  private block(indent: number): Node {
    const { n, text } = this.lines[this.at];
    const first = text.slice(indent);
    if (/^-(\s|$)/.test(first)) return this.sequence(indent);
    if (KEY.test(first)) return this.mapping(indent);
    this.at++;
    return { ...this.inline(first, n, indent + 1), line: n, col: indent + 1 };
  }
  private sequence(indent: number): Node {
    const items: Node[] = [], start = this.lines[this.at];
    while (this.at < this.lines.length && this.lines[this.at].indent === indent && /^-(\s|$)/.test(this.lines[this.at].text.slice(indent))) {
      const line = this.lines[this.at], rest = line.text.slice(indent + 1), inner = indent + 1 + rest.length - rest.trimStart().length;
      if (!rest.trim()) { this.at++; items.push(this.below(indent, line.n, indent + 2)); continue; }
      // "- key: value": a mapping that starts after the dash.
      if (KEY.test(rest.trimStart())) { this.lines[this.at] = { n: line.n, indent: inner, text: `${' '.repeat(inner)}${rest.trimStart()}` }; items.push(this.mapping(inner)); continue; }
      this.at++;
      items.push(this.inline(rest.trim(), line.n, inner + 1));
    }
    return { kind: 'seq', items, line: start.n, col: indent + 1 };
  }
  private mapping(indent: number): Node {
    const entries: Entry[] = [], start = this.lines[this.at];
    while (this.at < this.lines.length && this.lines[this.at].indent === indent) {
      const line = this.lines[this.at], text = line.text.slice(indent), found = KEY.exec(text);
      if (!found) throw this.fault("Invalid YAML: could not find expected ':':", line.n + 1, 1);
      const key = found[1].replace(/^(["'])(.*)\1$/, '$2'), after = indent + found[1].length + found[2].length + 1;
      const rest = line.text.slice(after), col = after + rest.length - rest.trimStart().length + 1;
      this.at++;
      if (!rest.trim()) { entries.push({ key, value: this.below(indent, line.n, after + 1, true), line: line.n, col: indent + 1 }); continue; }
      const value = this.inline(rest.trim(), line.n, col);
      // Something further in under a plain value: more of its text, or a key that stands too far to the right.
      while (this.lines[this.at] && this.lines[this.at].indent > indent) {
        const next = this.lines[this.at], colon = /:(\s|$)/.exec(next.text);
        if (colon) throw this.fault('Invalid YAML: inconsistent indentation:', next.n, colon.index + 1);
        if (value.kind === 'scalar') value.value += ` ${next.text.trim()}`;
        this.at++;
      }
      entries.push({ key, value, line: line.n, col: indent + 1 });
    }
    const next = this.lines[this.at];
    if (next && next.indent > indent) throw this.fault('Invalid YAML: inconsistent indentation:', next.n, next.indent + 1);
    return { kind: 'map', entries, line: start.n, col: indent + 1 };
  }
  // The value on the lines under a key or a dash.
  private below(indent: number, line: number, col: number, key = false): Node {
    const next = this.lines[this.at];
    if (next && (next.indent > indent || (key && next.indent === indent && /^-(\s|$)/.test(next.text.slice(indent))))) return this.block(next.indent);
    return { kind: 'scalar', value: null, line, col };
  }
  private inline(text: string, line: number, col: number): Node {
    if (text.startsWith('[') || text.startsWith('{')) {
      let whole = text;
      const open = (s: string) => (s.match(/[[{]/g)?.length ?? 0) > (s.match(/[\]}]/g)?.length ?? 0);
      while (open(whole) && this.at < this.lines.length && !KEY.test(this.lines[this.at].text.trim())) whole += ` ${this.lines[this.at++].text.trim()}`;
      if (open(whole)) throw this.at < this.lines.length ? this.fault(`Invalid YAML: did not find expected ',' or ${text[0] === '[' ? "']'" : "'}'"}:`, this.lines[this.at].n, this.lines[this.at].text.indexOf(':') + 1) : this.fault(`Invalid YAML: did not find expected ',' or ${text[0] === '[' ? "']'" : "'}'"}:`, this.raw.length + 1, 1);
      return this.flow(whole, line, col);
    }
    return { kind: 'scalar', value: text.replace(/^(["'])(.*)\1$/, '$2'), line, col };
  }
  private flow(text: string, line: number, col: number): Node {
    const inner = text.slice(1, text.lastIndexOf(text[0] === '[' ? ']' : '}'));
    const parts: { text: string; at: number }[] = [];
    let depth = 0, from = 0;
    for (let i = 0; i <= inner.length; i++) {
      if ('[{'.includes(inner[i] ?? ' ')) depth++; else if (']}'.includes(inner[i] ?? ' ')) depth--;
      if (i === inner.length || (inner[i] === ',' && depth === 0)) { const part = inner.slice(from, i); if (part.trim()) parts.push({ text: part.trim(), at: from + part.length - part.trimStart().length }); from = i + 1; }
    }
    if (text[0] === '[') return { kind: 'seq', items: parts.map(part => this.inline(part.text, line, col + 1 + part.at)), line, col };
    return { kind: 'map', line, col, entries: parts.map(part => { const [, key, gap] = /^(.*?):(\s*)/.exec(`${part.text}`) ?? ['', part.text, '']; return { key: key.replace(/^(["'])(.*)\1$/, '$2'), value: this.inline(part.text.slice(key.length + 1 + gap.length), line, col + 2 + part.at + key.length + gap.length), line, col: col + 1 + part.at }; }) };
  }
}
const KEY = /^("[^"]*"|'[^']*'|[^\s:#[{][^:]*?)(\s*):(?=\s|$)/;

export interface PlanRoute { to: string; via?: string; metric?: number; onlink?: boolean }
export interface Plan {
  id: string; renderer?: string; dhcp4?: boolean; dhcp6?: boolean; addresses: string[]; gateway4?: string; dns: string[]; search: string[]; routes: PlanRoute[]; name?: string; mac?: string; mtu?: number; optional?: boolean;
  // Kept for NetworkManager, in the files it writes.
  nm?: { uuid?: string; name?: string; pass: Record<string, string> };
  // What of the DHCP server's answer is used (dhcp4-overrides).
  over?: Record<string, string>;
  // Written only so that `netplan get` shows them again.
  extra: [string, string][];
}
export interface Netplan { version?: number; renderer?: string; ethernets: Record<string, Plan>; others: string[]; notes: string[] }
const KINDS = ['ethernets', 'wifis', 'bridges', 'bonds', 'vlans', 'tunnels', 'vrfs', 'modems', 'dummy-devices', 'virtual-ethernets', 'nm-devices', 'openvswitch'];
const PLAIN = ['optional', 'critical', 'wakeonlan', 'accept-ra', 'ignore-carrier', 'dhcp-identifier', 'macaddress', 'link-local', 'ipv6-privacy', 'ipv6-address-generation', 'dhcp6-overrides', 'gateway6', 'optional-addresses', 'activation-mode', 'routing-policy', 'auth', 'set-name'];
const OVERRIDES = ['use-dns', 'use-domains', 'use-hostname', 'use-mtu', 'use-ntp', 'use-routes', 'send-hostname'];
const bool = (text: string) => /^(true|on|yes|y)$/i.test(text) ? true : /^(false|off|no|n)$/i.test(text) ? false : null;

// Adds one file to what the files before it said.
export function readNetplan(plan: Netplan, file: string, text: string): Netplan {
  const reader = new Reader(file, text);
  const map = (node: Node) => { if (node.kind !== 'map') throw reader.bad('expected mapping (check indentation)', node); return node.entries; };
  const scalar = (node: Node) => { if (node.kind !== 'scalar') throw reader.bad('expected scalar', node); return node.value ?? ''; };
  const list = (node: Node) => { if (node.kind !== 'seq') throw reader.bad('expected sequence', node); return node.items; };
  const flag = (node: Node) => { const value = bool(scalar(node)); if (value === null) throw reader.bad(`invalid boolean value '${scalar(node)}'`, node); return value; };
  const count = (node: Node) => { if (!/^\d+$/.test(scalar(node))) throw reader.bad(`invalid unsigned int value '${scalar(node)}'`, node); return Number(scalar(node)); };
  const renderer = (node: Node) => { const value = scalar(node); if (!['networkd', 'NetworkManager'].includes(value)) throw reader.bad(`unknown renderer '${value}'`, node); return value; };
  const v6 = (value: string) => /^[0-9a-f:]*:[0-9a-f:]*$/i.test(value);
  for (const top of map(reader.read())) {
    if (top.key !== 'network') throw reader.bad(`unknown key '${top.key}'`, top);
    for (const { key, value, line, col } of map(top.value)) {
      if (key === 'version') { if (scalar(value) !== '2') throw reader.bad(`Only version 2 is supported`, value); plan.version = 2; continue; }
      if (key === 'renderer') { plan.renderer = renderer(value); continue; }
      if (!KINDS.includes(key)) throw reader.bad(`unknown key '${key}'`, { line, col });
      if (key !== 'ethernets') { plan.others.push(key); continue; }
      for (const { key: id, value: body } of map(value)) {
        const def = plan.ethernets[id] ??= { id, addresses: [], dns: [], search: [], routes: [], extra: [] };
        for (const entry of map(body)) {
          const { value } = entry;
          switch (entry.key) {
            case 'renderer': def.renderer = renderer(value); break;
            case 'dhcp4': def.dhcp4 = flag(value); break;
            case 'dhcp6': def.dhcp6 = flag(value); break;
            case 'dhcp4-overrides': for (const part of map(value)) {
              if (OVERRIDES.includes(part.key)) (def.over ??= {})[part.key] = String(flag(part.value)); else if (part.key === 'route-metric') (def.over ??= {})[part.key] = String(count(part.value)); else if (part.key === 'hostname') (def.over ??= {})[part.key] = scalar(part.value); else throw reader.bad(`unknown key '${part.key}'`, part);
            } break;
            case 'optional': def.optional = flag(value); break;
            case 'mtu': def.mtu = count(value); break;
            case 'addresses': for (const item of list(value)) {
              const address = scalar(item), [ip, bits] = address.split('/');
              if (bits === undefined) throw reader.bad(`address '${address}' is missing /prefixlength`, value);
              if (!isIp(ip) && !v6(ip)) throw reader.bad(`malformed address '${address}', must be X.X.X.X/NN or X:X:X:X:X:X:X:X/NN`, value);
              if (!/^\d+$/.test(bits) || Number(bits) > (isIp(ip) ? 32 : 128) || Number(bits) === 0) throw reader.bad(`invalid prefix length in address '${address}'`, value);
              if (!def.addresses.includes(address)) def.addresses.push(address);
            } break;
            case 'gateway4': if (!isIp(scalar(value))) throw reader.bad(`invalid IPv4 address '${scalar(value)}'`, value); def.gateway4 = scalar(value); plan.notes.push("`gateway4` has been deprecated, use default routes instead.\nSee the 'Default routes' section of the documentation for more details."); break;
            case 'nameservers': for (const part of map(value)) {
              if (part.key === 'addresses') { for (const item of list(part.value)) { const ip = scalar(item); if (!isIp(ip) && !v6(ip)) throw reader.bad(`malformed address '${ip}', must be X.X.X.X or X:X:X:X:X:X:X:X`, part.value); if (!def.dns.includes(ip)) def.dns.push(ip); } }
              else if (part.key === 'search') { for (const item of list(part.value)) if (!def.search.includes(scalar(item))) def.search.push(scalar(item)); }
              else throw reader.bad(`unknown key '${part.key}'`, part);
            } break;
            case 'routes': for (const item of list(value)) {
              const route: PlanRoute = { to: '' };
              for (const part of map(item)) {
                const text = scalar(part.value);
                if (part.key === 'to') { if (text !== 'default' && !isIp(text.split('/')[0]) && !v6(text.split('/')[0])) throw reader.bad(`invalid IP family '-1'`, part.value); route.to = text === '0.0.0.0/0' ? 'default' : text; }
                else if (part.key === 'via') { if (!isIp(text) && !v6(text)) throw reader.bad(`invalid IP family '-1'`, part.value); route.via = text; }
                else if (part.key === 'metric') route.metric = count(part.value);
                else if (part.key === 'on-link') route.onlink = flag(part.value);
                else if (!['from', 'type', 'scope', 'table', 'mtu', 'congestion-window', 'advertised-receive-window'].includes(part.key)) throw reader.bad(`unknown key '${part.key}'`, part);
              }
              if (!route.to) throw reader.bad("route must include both a 'to' and 'via' IP", item);
              def.routes.push(route);
            } break;
            case 'match': if (!map(value).length) def.name = '*'; for (const part of map(value)) { if (part.key === 'name') def.name = scalar(part.value); else if (part.key === 'macaddress') def.mac = scalar(part.value); else if (part.key !== 'driver') throw reader.bad(`unknown key '${part.key}'`, part); } break;
            case 'networkmanager': def.nm = { pass: {} }; for (const part of map(value)) { if (part.key === 'uuid') def.nm.uuid = scalar(part.value); else if (part.key === 'name') def.nm.name = scalar(part.value); else if (part.key === 'passthrough') for (const pass of map(part.value)) def.nm.pass[pass.key] = scalar(pass.value); } break;
            default:
              if (!PLAIN.includes(entry.key)) throw reader.bad(`unknown key '${entry.key}'`, entry);
              if (value.kind === 'scalar') def.extra.push([entry.key, value.value ?? '']);
          }
        }
      }
    }
  }
  return plan;
}

// The settings as `netplan get` prints them.
export function writeNetplan(plan: Netplan): string {
  const out: string[] = [];
  if (plan.version) out.push('version: 2');
  if (plan.renderer) out.push(`renderer: ${plan.renderer}`);
  const defs = Object.values(plan.ethernets).sort((a, b) => a.id < b.id ? -1 : 1);
  if (defs.length) out.push('ethernets:', ...defs.flatMap(def => [`  ${def.id}:`, ...planLines(def).map(line => `    ${line}`)]));
  return out.length ? `network:\n${out.map(line => `  ${line}\n`).join('')}` : '';
}
export function planLines(def: Plan): string[] {
  const out: string[] = [];
  if (def.renderer) out.push(`renderer: ${def.renderer}`);
  if (def.name || def.mac) { out.push(def.name === '*' && !def.mac ? 'match: {}' : 'match:'); if (def.name && def.name !== '*') out.push(`  name: "${def.name}"`); if (def.mac) out.push(`  macaddress: "${def.mac}"`); }
  if (def.optional !== undefined) out.push(`optional: ${def.optional}`);
  if (def.addresses.length) out.push('addresses:', ...def.addresses.map(address => `- "${address}"`));
  if (def.dns.length || def.search.length) out.push('nameservers:', ...(def.dns.length ? ['  addresses:', ...def.dns.map(ip => `  - ${ip}`)] : []), ...(def.search.length ? ['  search:', ...def.search.map(name => `  - ${name}`)] : []));
  if (def.gateway4) out.push(`gateway4: ${def.gateway4}`);
  if (def.dhcp4 !== undefined) out.push(`dhcp4: ${def.dhcp4}`);
  if (def.over) out.push('dhcp4-overrides:', ...Object.entries(def.over).map(([key, value]) => `  ${key}: ${value}`));
  if (def.dhcp6 !== undefined) out.push(`dhcp6: ${def.dhcp6}`);
  if (def.mtu) out.push(`mtu: ${def.mtu}`);
  for (const [key, value] of def.extra) out.push(`${key}: ${value}`);
  if (def.routes.length) out.push('routes:', ...def.routes.flatMap(({ to, via, metric, onlink }) => { const parts = [...(metric !== undefined ? [`metric: ${metric}`] : []), `to: "${to}"`, ...(via ? [`via: "${via}"`] : []), ...(onlink !== undefined ? [`on-link: ${onlink}`] : [])]; return parts.map((part, i) => `${i ? '  ' : '- '}${part}`); }));
  if (def.nm) out.push('networkmanager:', ...(def.nm.uuid ? [`  uuid: "${def.nm.uuid}"`] : []), ...(def.nm.name ? [`  name: "${def.nm.name}"`] : []), ...(Object.keys(def.nm.pass).length ? ['  passthrough:', ...Object.entries(def.nm.pass).map(([key, value]) => `    ${key}: "${value}"`)] : []));
  return out;
}
