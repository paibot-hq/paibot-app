// Access lists: whether their lines let a packet through. The first line that fits decides; what fits none is refused.
import type { Section } from './device.ts';
import type { Packet } from './net.ts';
import { parseIp } from './ip.ts';

// The port numbers IOS writes as names.
export const PORTS: Record<string, number> = { 'ftp-data': 20, ftp: 21, telnet: 23, smtp: 25, tacacs: 49, domain: 53, bootps: 67, bootpc: 68, tftp: 69, www: 80, pop3: 110, ntp: 123, snmp: 161, snmptrap: 162, bgp: 179, syslog: 514 };
export const portNumber = (word: string) => PORTS[word] ?? Number(word);
export const portText = (word: string) => Object.entries(PORTS).find(([, number]) => number === Number(word))?.[0] ?? word;

// Reads one line ("10 permit tcp 10.0.0.0 0.0.0.255 any eq www") against a packet.
export function fits(text: string, p: Packet, standard: boolean): boolean {
  const words = text.split(' ').slice(2);
  const address = (ip: number): boolean => {
    const word = words.shift();
    if (word === 'any') return true;
    if (word === 'host') return parseIp(words.shift()!) === ip;
    const base = parseIp(word ?? '')!;
    if (standard && (words[0] === undefined || !/^\d/.test(words[0]))) return base === ip;
    return ((base ^ ip) & ~parseIp(words.shift()!)!) === 0;
  };
  if (standard) return address(p.src);
  const proto = words.shift()!;
  const ports = (port: number): boolean => {
    const word = words[0];
    if (word === 'eq' || word === 'neq' || word === 'gt' || word === 'lt') { words.shift(); const number = portNumber(words.shift()!); return word === 'eq' ? port === number : word === 'neq' ? port !== number : word === 'gt' ? port > number : port < number; }
    if (word === 'range') { words.shift(); const from = portNumber(words.shift()!), to = portNumber(words.shift()!); return port >= from && port <= to; }
    return true;
  };
  const src = address(p.src), sport = ports(p.sport), dst = address(p.dst), dport = ports(p.dport);
  if (proto !== 'ip' && proto !== p.proto) return false;
  if (!src || !dst || !sport || !dport) return false;
  for (const word of words) {
    if (word === 'established') { if (!p.established) return false; }
    else if (word !== 'log' && proto === 'icmp' && word !== p.type) return false;
  }
  return true;
}
export function permitted(s: Section, p: Packet): { ok: boolean; line: string | null } {
  const standard = s.head.startsWith('ip access-list standard');
  for (const line of [...s.lines].sort((a, b) => a.rank - b.rank)) {
    if (!/^\d+ (permit|deny) /.test(line.text)) continue;
    if (fits(line.text, p, standard)) return { ok: line.text.split(' ')[1] === 'permit', line: line.text.split(' ')[0] };
  }
  return { ok: false, line: null };
}
