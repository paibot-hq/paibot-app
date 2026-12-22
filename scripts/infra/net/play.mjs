// What the scripts here share: opening a practice network as the network book's files describe it, and typing on it.
import { existsSync, readFileSync } from 'node:fs';
import { openNet } from '../../../src/tools/infra/net/open.ts';
import { Session } from '../../../src/tools/infra/net/cli.ts';
import { broadcastOf, eui64, inNet, ip6Text, ipText, isPrivate, lengthOf, linkLocalOf, maskOf, network6, networkOf, parseIp, parseIp6, parseMac, wildOf } from '../../../src/tools/infra/net/ip.ts';

export const book = new URL('../../../src/tools/infra/network/', import.meta.url);
export const read = path => { const url = new URL(path, book); return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null; };

export class Play {
  constructor(topology, setup = {}) { const { net, wrong } = openNet(topology, setup); this.net = net; this.wrong = wrong; this.sessions = new Map(); }
  session(name, prepare = true) {
    let s = this.sessions.get(name);
    if (!s) { const dev = this.net.device(name); if (!dev) throw new Error(`no device ${name}`); this.sessions.set(name, s = new Session(this.net, dev)); if (prepare && s.top.kind === 'ios' && !s.pending) s.top.level = 15; }
    return s;
  }
  // [[device, line, ...], ...] as a lab's answers have them: "> " starts what answers a question.
  type(steps, prepare = true) { const out = []; for (const [name, ...lines] of steps ?? []) for (const line of lines) { const s = this.session(name, prepare); const prompt = s.prompt; out.push({ name, prompt, line, out: s.input(line.startsWith('> ') ? line.slice(2) : line) }); } return out; }
}

// The functions a "calc" check may use. Addresses are written "192.168.1.50/26".
const cidr = text => { const [ip, length] = text.split('/'); const value = parseIp(ip); if (value === null || !(Number(length) >= 0 && Number(length) <= 32)) throw new Error(`not an address: ${text}`); return [value, Number(length)]; };
const size = length => 2 ** (32 - length);
export const CALC = {
  network: text => { const [ip, n] = cidr(text); return ipText(networkOf(ip, n)); }, broadcast: text => { const [ip, n] = cidr(text); return ipText(broadcastOf(ip, n)); },
  first: text => { const [ip, n] = cidr(text); return ipText(networkOf(ip, n) + 1); }, last: text => { const [ip, n] = cidr(text); return ipText(broadcastOf(ip, n) - 1); },
  mask: n => ipText(maskOf(n)), wildcard: n => ipText(wildOf(n)), length: mask => { const n = lengthOf(parseIp(mask)); if (n === null) throw new Error(`not a mask: ${mask}`); return n; },
  addresses: size, hosts: n => size(n) - 2,
  // The longest prefix that holds so many hosts.
  fit: hosts => { for (let n = 30; n > 0; n--) if (size(n) - 2 >= hosts) return n; return 0; },
  inside: (ip, net) => { const [base, n] = cidr(net); return inNet(parseIp(ip), base, n); }, same: (a, b, n) => networkOf(parseIp(a), n) === networkOf(parseIp(b), n),
  overlap: (a, b) => { const [x, m] = cidr(a), [y, n] = cidr(b); return networkOf(x, Math.min(m, n)) === networkOf(y, Math.min(m, n)); },
  // The nth subnet (from 1) of a network cut into /to.
  nth: (net, to, n) => { const [base, from] = cidr(net); return ipText(networkOf(base, from) + size(to) * (n - 1)); }, parts: (from, to) => 2 ** (to - from),
  // Whether an address fits an address and wildcard, as in an access list.
  matches: (ip, base, wild) => ((parseIp(ip) ^ parseIp(base)) & ~parseIp(wild)) === 0, isPrivate: ip => isPrivate(parseIp(ip)),
  binary: n => n.toString(2).padStart(8, '0'), hex: (n, digits = 2) => n.toString(16).padStart(digits, '0'),
  ip6: text => ip6Text(parseIp6(text), false), network6: text => { const [ip, n] = text.split('/'); return ip6Text(network6(parseIp6(ip), Number(n)), false); }, eui64: (prefix, mac) => ip6Text(network6(parseIp6(prefix), 64) | eui64(parseMac(mac)), false), linkLocal: mac => ip6Text(linkLocalOf(parseMac(mac)), false),
};
export const calc = expr => new Function(...Object.keys(CALC), `return (${expr});`)(...Object.values(CALC));
