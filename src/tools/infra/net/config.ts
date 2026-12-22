// What can be typed in configuration mode, and what it does to the configuration. A line replaces the one with the same key; "no" takes
// away what it begins with. `rank` is the place in `show running-config`.
import { Grammar, shortName, vlanList, vlanText, type Values } from './grammar.ts';
import { drop, globals, has, put, section, sections, value, type Device, type Section } from './device.ts';
import { inNet, ipText, isHost, lengthOf, maskOf, networkOf, parseIp, parseIp6 } from './ip.ts';
import type { Net } from './net.ts';
import { portText } from './acl.ts';

export type Mode = 'config' | 'if' | 'subif' | 'range' | 'router' | 'router6' | 'vlan' | 'std' | 'ext' | 'dhcp' | 'line' | 'radius' | 'tacacs' | 'group' | 'raguard' | 'track';
export const MODES: Record<Mode, string> = { config: 'config', if: 'config-if', subif: 'config-subif', range: 'config-if-range', router: 'config-router', router6: 'config-rtr', vlan: 'config-vlan', std: 'config-std-nacl', ext: 'config-ext-nacl', dhcp: 'dhcp-config', line: 'config-line', radius: 'config-radius-server', tacacs: 'config-server-tacacs', group: 'config-sg', raguard: 'config-nd-raguard', track: 'config-track' };

export interface Work { net: Net; dev: Device; at: Section[]; no: boolean; reset?: boolean; say(text: string): void; enter(mode: Mode, at: Section[]): void; ask(prompt: string, next: (line: string) => void, secret?: boolean): void }
export interface Conf {
  pattern: string; key?: string; rank: number; on?: 'router' | 'switch';
  // Written "no ..." when it is off, and not at all when it is on.
  neg?: true;
  text?: (v: Values, words: string[]) => string;
  // Does it by itself (true), refuses it with a message (false), or leaves the rest to the usual way (nothing).
  run?: (w: Work, v: Values, text: string, words: string[]) => boolean | void;
}

const c = (rank: number, pattern: string, more: Omit<Conf, 'pattern' | 'rank'> = {}): Conf => ({ pattern, rank, ...more });
const on = (kind: Conf['on'], list: Conf[]) => list.map(entry => ({ ...entry, on: kind }));
export const newSection = (dev: Device, head: string): Section => section(dev, head) ?? (dev.run.push({ head, lines: [] }), dev.run.at(-1)!);
const removeSection = (dev: Device, head: string) => { dev.run = dev.run.filter(s => s.head !== head); };
// Opens a section of its own ("no" removes it).
const open = (mode: Mode, head: (v: Values) => string, first?: (w: Work, s: Section, v: Values) => void): Conf['run'] => (w, v) => {
  if (w.no) { removeSection(w.dev, head(v)); return true; }
  const fresh = !section(w.dev, head(v)), s = newSection(w.dev, head(v));
  if (fresh) first?.(w, s, v);
  w.enter(mode, [s]);
  return true;
};

// A made-up hash in the shape of the real one; the word behind it is kept beside the configuration.
export function hash(dev: Device, word: string): string {
  const letters = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let n = 2166136261; const out: string[] = [];
  for (let i = 0; i < 57; i++) { for (const ch of `${word}${i}${dev.name}`) n = Math.imul(n ^ ch.charCodeAt(0), 16777619) >>> 0; out.push(letters[n % 64]); }
  const text = `$9$${out.slice(0, 14).join('')}$${out.slice(14).join('')}`;
  dev.secrets[text] = word;
  return text;
}
// "Type 7": a fixed key turned over the letters, which anyone can turn back.
const KEY7 = 'dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87';
export const type7 = (word: string) => { const from = word.length % 16; return `${String(from).padStart(2, '0')}${[...word].map((ch, i) => (ch.charCodeAt(0) ^ KEY7.charCodeAt((from + i) % KEY7.length)).toString(16).padStart(2, '0').toUpperCase()).join('')}`; };
export const plain7 = (text: string) => { const from = Number(text.slice(0, 2)); return (text.slice(2).match(/../g) ?? []).map((pair, i) => String.fromCharCode(parseInt(pair, 16) ^ KEY7.charCodeAt((from + i) % KEY7.length))).join(''); };
const hidden = (w: Work, word: string) => has(globals(w.dev), 'service password-encryption') ? `7 ${type7(word)}` : word;
// The word a "password ..." line stands for.
export const passwordOf = (text: string | undefined) => text === undefined ? undefined : text.startsWith('7 ') ? plain7(text.slice(2)) : text.replace(/^0 /, '');

const ACL_IP = '(any|host <a=ip>|<a=ip> <b=ip>)', ACL_IP2 = '(any|host <c=ip>|<c=ip> <d=ip>)';
const OP = '[(eq|gt|lt|neq) <p=word>|range <p=word> <q=word>]', OP2 = '[(eq|gt|lt|neq) <r=word>|range <r=word> <s=word>]';
const EXT = [
  `(ip|ospf) ${ACL_IP} ${ACL_IP2} [log]`, `icmp ${ACL_IP} ${ACL_IP2} [echo|echo-reply|unreachable|time-exceeded] [log]`,
  `tcp ${ACL_IP} ${OP} ${ACL_IP2} ${OP2} [established] [log]`, `udp ${ACL_IP} ${OP} ${ACL_IP2} ${OP2} [log]`,
];
const STD = '(any|host <a=ip>|<a=ip> [<b=ip>]) [log]';
// Addresses as IOS writes them back: the bits a wildcard leaves open are zero, 0.0.0.0 is a host, 255.255.255.255 is any.
function tidy(list: string[], standard: boolean): string[] {
  const out: string[] = [];
  for (let i = 0; i < list.length; i++) {
    if (list[i] === 'host') { out.push(list[i], list[++i]); continue; }
    const ip = parseIp(list[i]), wild = ip === null ? null : parseIp(list[i + 1] ?? '');
    if (ip === null || wild === null) { out.push(list[i]); continue; }
    i++;
    if (wild === 0) out.push(...(standard ? [] : ['host']), ipText(ip)); else if (wild === 0xffffffff) out.push('any'); else out.push(ipText((ip & ~wild) >>> 0), ipText(wild));
  }
  return out;
}
// A line of an access list, numbered on from the last one.
function entry(w: Work, s: Section, words: string[], seq?: number): boolean {
  let list = [...words];
  if (s.head.startsWith('ip access-list standard')) list = list.filter(word => word !== 'host');
  for (let i = 0; i < list.length; i++) if (/^(eq|gt|lt|neq|range)$/.test(list[i])) for (let k = 1; k <= (list[i] === 'range' ? 2 : 1); k++) {
    const text = portText(list[i + k]);
    if (!/^\d+$/.test(text) && !/^(ftp-data|ftp|telnet|smtp|tacacs|domain|bootps|bootpc|tftp|www|pop3|ntp|snmp|snmptrap|bgp|syslog)$/.test(text)) { w.say("% Invalid port name or number"); return true; }
    list[i + k] = text;
  }
  list = tidy(list, s.head.includes('standard'));
  const text = list.join(' '), old = s.lines.find(line => line.text.replace(/^\d+ /, '') === text);
  if (w.no) { if (seq !== undefined && !words.length) drop(s, line => line.rank === seq); else if (old) drop(s, line => line === old); else w.say('%Entry not found'); return true; }
  if (old && list[0] !== 'remark') return true;
  const rank = seq ?? Math.max(0, ...s.lines.map(line => Math.floor(line.rank / 10) * 10)) + 10;
  if (s.lines.some(line => line.rank === rank)) { w.say('% Duplicate sequence number'); return true; }
  s.lines.push({ key: String(rank), text: list[0] === 'remark' ? text : `${rank} ${text}`, rank });
  return true;
}
const numbered = (kind: 'standard' | 'extended'): Conf['run'] => (w, v, _, words) => { const s = newSection(w.dev, `ip access-list ${kind} ${v.id}`); return entry(w, s, words.slice(2)); };
const inside: Conf['run'] = (w, v, _, words) => entry(w, w.at[0], v.seq ? words.slice(1) : words, v.seq ? Number(v.seq) : undefined);

const login: Conf['run'] = (w, v, _, words) => {
  if (w.no) return;
  const how = words.includes('secret') ? 'secret' : 'password', word = v.line.replace(/^0 /, '');
  const text = `username ${v.name}${v.level && v.level !== '1' ? ` privilege ${v.level}` : ''} ${how} ${how === 'secret' ? `9 ${hash(w.dev, word)}` : `${hidden(w, word).startsWith('7 ') ? '' : '0 '}${hidden(w, word)}`}`;
  put(globals(w.dev), { key: `username ${v.name}`, text, rank: 60 });
  return true;
};

const GLOBAL: Conf[] = [
  c(10, 'hostname <word>', { key: 'hostname' }),
  c(2, 'service password-encryption', { run(w) {
    if (w.no) return;
    put(globals(w.dev), { key: 'service password-encryption', text: 'service password-encryption', rank: 2 });
    for (const line of w.dev.run.flatMap(s => s.lines)) line.text = line.text.replace(/^(username \S+(?: privilege \d+)? password) 0 (.+)$/, (_, head, word) => `${head} 7 ${type7(word)}`).replace(/^(enable password|password) (?!7 )(.+)$/, (_, head, word) => `${head} 7 ${type7(word)}`);
    return true;
  } }),
  c(3, 'service dhcp', { neg: true }),
  c(14, 'enable secret <line>', { key: 'enable secret', run(w, v) { if (w.no) return; put(globals(w.dev), { key: 'enable secret', text: `enable secret 9 ${hash(w.dev, v.line.replace(/^0 /, ''))}`, rank: 14 }); return true; } }),
  c(15, 'enable password <line>', { key: 'enable password', run(w, v) { if (w.no) return; put(globals(w.dev), { key: 'enable password', text: `enable password ${hidden(w, v.line.replace(/^0 /, ''))}`, rank: 15 }); return true; } }),
  c(16, 'aaa new-model'),
  c(17, 'aaa group server (radius|tacacs+) <word>', { run: (w, v, text) => open('group', () => text)!(w, v, text, []) }),
  c(18, 'aaa authentication login (default|<list=word>) <line>', { key: '3', run: (w, v, text, words) => { if (!has(globals(w.dev), 'aaa new-model')) { w.say("% Invalid input detected at '^' marker."); return true; } if (!w.no) { put(globals(w.dev), { key: words.slice(0, 4).join(' '), text, rank: 18 }); return true; } } }),
  c(19, 'aaa authentication enable default <line>', { key: 'aaa authentication enable default' }),
  c(19, 'aaa authorization exec (default|<list=word>) <line>'),
  c(19, 'aaa accounting exec default start-stop group <word>'),
  c(30, 'ip domain lookup', { neg: true }), c(30, 'ip domain-lookup', { neg: true, text: () => 'ip domain lookup' }),
  c(31, 'ip domain name <word>', { key: 'ip domain name' }), c(31, 'ip domain-name <word>', { key: 'ip domain name', text: v => `ip domain name ${v.word}` }),
  c(32, 'ip name-server <ip>', { key: 'ip name-server' }),
  c(28, 'ip routing', { run(w) { const s = globals(w.dev), l2 = w.dev.spec.kind === 'switch'; drop(s, line => line.key === 'ip routing' || line.key === 'no ip routing'); if (l2 !== w.no) put(s, { key: l2 ? 'ip routing' : 'no ip routing', text: l2 ? 'ip routing' : 'no ip routing', rank: 28 }); return true; } }),
  c(36, 'ip dhcp excluded-address <ip> [<to=ip>]'),
  c(37, 'ip dhcp pool <word>', { run: open('dhcp', v => `ip dhcp pool ${v.word}`) }),
  c(45, 'ipv6 unicast-routing'),
  c(60, 'username <name=word> [privilege <level=n:0-15>] (secret|password) <line>', { key: 'username', run: login }),
  c(60, 'username <name=word> privilege <level=n:0-15>', { run(w, v) { if (w.no) return; const s = globals(w.dev), old = value(s, `username ${v.name}`)?.replace(/^privilege \d+ /, ''); put(s, { key: `username ${v.name}`, text: `username ${v.name} privilege ${v.level}${old ? ` ${old}` : ''}`, rank: 60 }); return true; } }),
  c(62, 'track <n:1-1000> interface <if> line-protocol', { run: (w, v, text) => open('track', () => text)!(w, v, text, []) }),
  c(79, 'interface <if>', { run(w, v) {
    const { dev, net } = w, name = v.if, kind = /^[A-Za-z-]+/.exec(name)![0], head = `interface ${name}`, physical = dev.ports.includes(name.replace(/\..*$/, ''));
    if ((kind.endsWith('Ethernet') && !physical) || (kind === 'Vlan' && (dev.spec.kind !== 'switch' || Number(name.slice(4)) > 4094 || name === 'Vlan0')) || (name.includes('.') && dev.spec.kind !== 'router')) { w.say("% Invalid input detected at '^' marker."); return true; }
    if (w.no && dev.ports.includes(name) && w.reset) { const s = section(dev, head)!; s.lines = dev.spec.kind === 'router' ? [{ key: 'no ip address', text: 'no ip address', rank: 10 }, { key: 'shutdown', text: 'shutdown', rank: 90 }] : []; delete dev.down[name]; delete dev.portSecurity[name]; w.say(`Interface ${name} set to default configuration`); return true; }
    if (w.no) { if (dev.ports.includes(name)) w.say('% Cannot remove a physical interface'); else { removeSection(dev, head); if (kind === 'Port-channel') for (const s of sections(dev, 'interface ')) if (value(s, 'channel-group')?.startsWith(`${name.slice(12)} `)) { drop(s, line => line.key === 'channel-group'); put(s, { key: 'shutdown', text: 'shutdown', rank: 90 }); } } net.changed(); return true; }
    const fresh = !section(dev, head), s = newSection(dev, head);
    if (fresh && kind !== 'Port-channel') put(s, { key: 'no ip address', text: 'no ip address', rank: 10 });
    if (fresh && kind === 'Port-channel' && dev.spec.kind === 'router') put(s, { key: 'no ip address', text: 'no ip address', rank: 10 });
    w.enter(name.includes('.') ? 'subif' : 'if', [s]);
    return true;
  } }),
  c(79, 'interface range <line>', { run(w, v) {
    const names: string[] = [];
    for (const part of v.line.split(',')) {
      const m = /^\s*([a-z-]+)\s*((?:\d+\/)*)(\d+)(?:\s*-\s*(\d+))?\s*$/i.exec(part);
      const kind = m && ['GigabitEthernet', 'Vlan', 'Port-channel'].filter(k => k.toLowerCase().startsWith(m[1].toLowerCase()));
      if (!m || kind!.length !== 1) { w.say("% Invalid input detected at '^' marker."); return true; }
      for (let n = Number(m[3]); n <= Number(m[4] ?? m[3]); n++) names.push(`${kind![0]}${m[2]}${n}`);
    }
    const list = names.map(name => section(w.dev, `interface ${name}`));
    if (list.some(s => !s)) { w.say("% Invalid input detected at '^' marker."); return true; }
    w.enter('range', list as Section[]);
    return true;
  } }),
  c(100, 'ip route <ip> <mask> (<if> [<via=ip>]|<via=ip>) [<n:1-255>] [name <word>]', { run(w, v, text) {
    if (networkOf(parseIp(v.ip)!, lengthOf(parseIp(v.mask)!)!) !== parseIp(v.ip)) { w.say('%Inconsistent address and mask'); return true; }
    if (!w.no && v.if && !section(w.dev, `interface ${v.if}`)) { w.say("% Invalid input detected at '^' marker."); return true; }
    if (!w.no && v.via && w.net.owns(w.dev, parseIp(v.via)!)) { w.say("%Invalid next hop address (it's this router)"); return true; }
    if (!w.no && v.if && !v.via && /Ethernet/.test(v.if)) w.say('%Default route without gateway, if not a point-to-point interface, may impact performance');
    if (!w.no) { put(globals(w.dev), { key: `ip route ${v.ip} ${v.mask}${v.if ? ` ${v.if}` : ''}${v.via ? ` ${v.via}` : ''}`, text: v.n === '1' ? text.replace(/ 1( name .*)?$/, '$1') : text, rank: 100 }); return true; }
  } }),
  c(101, 'ipv6 route <prefix6> (<if> [<via=ip6>]|<via=ip6>) [<n:1-254>]', { run(w, v) { if (!w.no && !v.if && v.via && parseIp6(v.via)! >> 118n === 0x3fan) { w.say('% Interface has to be specified for a link-local nexthop'); return true; } } }),
  c(90, 'router ospf <n:1-65535>', { run: open('router', v => `router ospf ${v.n}`) }),
  c(104, 'ipv6 router ospf <n:1-65535>', { run(w, v, text) { if (!w.no && !has(globals(w.dev), 'ipv6 unicast-routing')) { w.say('% IPv6 routing not enabled'); return true; } return open('router6', () => text)!(w, v, text, []); } }),
  c(103, `access-list <id=n:1-99> (permit|deny) ${STD}`, { run: numbered('standard') }),
  ...EXT.map(form => c(103, `access-list <id=n:100-199> (permit|deny) ${form}`, { run: numbered('extended') })),
  c(103, 'access-list <id=n:1-99> remark <line>', { run: numbered('standard') }), c(103, 'access-list <id=n:100-199> remark <line>', { run: numbered('extended') }),
  c(103, 'ip access-list standard <word>', { run: open('std', v => `ip access-list standard ${v.word}`) }),
  c(103, 'ip access-list extended <word>', { run: open('ext', v => `ip access-list extended ${v.word}`) }),
  c(103, 'ip access-list resequence <word> <from=n> <step=n>', { run(w, v) { const s = sections(w.dev, 'ip access-list ').find(x => x.head.endsWith(` ${v.word}`)); if (s) [...s.lines].sort((a, b) => a.rank - b.rank).forEach((line, i) => { line.rank = Number(v.from) + i * Number(v.step); line.key = String(line.rank); line.text = line.text.replace(/^\d+/, String(line.rank)); }); return true; } }),
  c(98, 'ip nat pool <word> <ip> <to=ip> (netmask <mask>|prefix-length <n:1-32>)', { key: '4' }),
  c(99, 'ip nat inside source static <ip> <to=ip>'),
  c(99, 'ip nat inside source static (tcp|udp) <ip> <a=n:1-65535> (<to=ip>|interface <if>) <b=n:1-65535>'),
  c(99, 'ip nat inside source list <word> (interface <if>|pool <pool=word>) [overload]', { run(w, v, text) { if (w.no) { w.dev.nat = []; return; } put(globals(w.dev), { key: `ip nat inside source list ${v.word}`, text: v.if && !text.endsWith(' overload') ? `${text} overload` : text, rank: 99 }); return true; } }),
  c(12, 'logging buffered [<n:4096-2147483647>]', { key: 'logging buffered' }),
  c(12, 'logging console [emergencies|alerts|critical|errors|warnings|notifications|informational|debugging]', { neg: true, key: 'logging console' }),
  c(102, 'logging trap (emergencies|alerts|critical|errors|warnings|notifications|informational|debugging|<n:0-7>)', { key: 'logging trap', text: v => `logging trap ${v.n ? LEVELS[Number(v.n)] : v.word ?? ''}`.trim(), run(w, v, _, words) { if (w.no) return; put(globals(w.dev), { key: 'logging trap', text: `logging trap ${v.n ? LEVELS[Number(v.n)] : words[2]}`, rank: 102 }); return true; } }),
  c(102, 'logging host <ip>'), c(102, 'logging <ip>', { text: v => `logging host ${v.ip}` }),
  c(102, 'logging facility (local0|local1|local2|local3|local4|local5|local6|local7|syslog|sys9)', { key: 'logging facility' }),
  c(1, 'service timestamps (log|debug) (datetime [msec] [localtime] [show-timezone]|uptime)', { key: '3' }), c(1.5, 'service sequence-numbers'),
  c(102, 'logging source-interface <if>', { key: 'logging source-interface' }),
  c(110, 'snmp-server community <word> (ro|rw) [<acl=word>]', { key: '3', text: (_, words) => words.map(word => word === 'ro' ? 'RO' : word === 'rw' ? 'RW' : word).join(' ') }),
  c(111, 'snmp-server location <line>', { key: 'snmp-server location' }), c(111, 'snmp-server contact <line>', { key: 'snmp-server contact' }),
  c(112, 'snmp-server enable traps [<line>]'), c(113, 'snmp-server host <ip> [traps] [version 2c] <word>', { text: (_, words) => words.filter(word => word !== 'traps').join(' ') }), c(113, 'snmp-server host <ip> [traps] version 3 (auth|noauth|priv) <word>', { text: (_, words) => words.filter(word => word !== 'traps').join(' ') }),
  c(109, 'snmp-server group <word> v3 (auth|noauth|priv) [read <view=word>]'),
  c(109, 'snmp-server user <word> <group=word> v3 auth sha <a=word> priv aes 128 <b=word>', { run(w) { if (w.no) return; w.dev.files['nvram:snmp'] = 'user'; return true; } }),
  c(140, 'ntp server <ip>'),
  c(116, 'radius server <word>', { run: open('radius', v => `radius server ${v.word}`) }),
  c(115, 'tacacs server <word>', { run: open('tacacs', v => `tacacs server ${v.word}`) }),
  c(120, 'banner motd <line>', { key: 'banner motd', run(w, v) { if (w.no) return; const mark = v.line[0], end = v.line.indexOf(mark, 1); if (end < 0) { w.say('% 練習用の環境では、始まりと終わりの印を同じ行に書いてください（例: banner motd # 関係者以外は操作しないでください #）'); return true; } put(globals(w.dev), { key: 'banner motd', text: `banner motd ^C${v.line.slice(1, end)}^C`, rank: 120 }); return true; } }),
  c(130, 'line (console|vty) <n:0-31> [<to=n:0-31>]', { run(w, v, _, words) { const s = sections(w.dev, `line ${words[1] === 'console' ? 'con' : 'vty'}`); if (!w.no) w.enter('line', words[1] === 'console' ? s.slice(0, 1) : v.to === '4' ? s.slice(0, 1) : v.to ? s : s.slice(0, 1)); return true; } }),
  c(33, 'ip ssh version <n:1-2>', { key: 'ip ssh version' }), c(33, 'ip ssh time-out <n:1-120>', { key: 'ip ssh time-out' }), c(33, 'ip ssh authentication-retries <n:0-5>', { key: 'ip ssh authentication-retries' }),
  c(34, 'ip scp server enable'), c(97, 'ip http server', { neg: true }), c(97, 'ip http secure-server', { neg: true }),
  c(0, 'crypto key generate rsa [general-keys] [modulus <n:360-4096>]', { run(w, v) {
    if (w.no) return true;
    const host = value(globals(w.dev), 'hostname')!, domain = value(globals(w.dev), 'ip domain name');
    if (/^(Router|Switch)$/.test(host)) { w.say('% Please define a hostname other than ' + host + '.'); return true; }
    if (!domain) { w.say('% Please define a domain-name first.'); return true; }
    const make = (bits: number) => { w.say(`% The key modulus size is ${bits} bits\n% Generating ${bits} bit RSA keys, keys will be non-exportable...\n[OK] (elapsed time was 1 seconds)`); w.dev.rsa = bits; w.net.note(w.dev, `%SSH-5-ENABLED: SSH ${bits >= 768 ? '2.0' : '1.5'} has been enabled`); };
    w.say(`The name for the keys will be: ${host}.${domain}`);
    if (v.n) make(Number(v.n));
    else { w.say('Choose the size of the key modulus in the range of 512 to 4096 for your\n  General Purpose Keys. Choosing a key modulus greater than 512 may take\n  a few minutes.\n'); w.ask('How many bits in the modulus [2048]: ', line => make(Number(line.trim()) || 2048)); }
    return true;
  } }),
  c(0, 'crypto key zeroize rsa', { run(w) { w.dev.rsa = 0; w.say('% All keys will be removed.\n% All router certs issued using these keys will also be removed.'); w.net.note(w.dev, '%SSH-5-DISABLED: SSH 2.0 has been disabled'); return true; } }),
  c(40, 'cdp run', { neg: true }), c(41, 'lldp run'),
  c(42, 'errdisable recovery cause (all|bpduguard|psecure-violation|arp-inspection|storm-control|dhcp-rate-limit)'), c(42, 'errdisable recovery interval <n:30-86400>', { key: 'errdisable recovery interval' }),
  ...on('switch', [
    c(75, 'vlan <vlans>', { run(w, v) {
      const ids = vlanList(v.vlans)!;
      if (ids.some(id => id >= 1002 && id <= 1005)) { w.say('%Default VLAN 1002 may not be deleted.'); return true; }
      if (w.no) { if (ids.includes(1)) { w.say('%Default VLAN 1 may not be deleted.'); return true; } for (const id of ids) removeSection(w.dev, `vlan ${id}`); return true; }
      const list = ids.filter(id => id !== 1).map(id => newSection(w.dev, `vlan ${id}`));
      w.enter('vlan', list.length ? list : [{ head: 'vlan 1', lines: [] }]);
      return true;
    } }),
    c(97, 'ip default-gateway <ip>', { key: 'ip default-gateway' }),
    c(43, 'ip dhcp snooping'), c(43, 'ip dhcp snooping vlan <vlans>', { key: 'ip dhcp snooping vlan', run: merged('ip dhcp snooping vlan', 43) }),
    c(43, 'ip dhcp snooping information option', { neg: true }),
    c(44, 'ip arp inspection vlan <vlans>', { key: 'ip arp inspection vlan', run: merged('ip arp inspection vlan', 44) }),
    c(50, 'spanning-tree mode (pvst|rapid-pvst|mst)', { key: 'spanning-tree mode' }),
    c(51, 'spanning-tree portfast default', {}), c(51, 'spanning-tree portfast bpduguard default'), c(51, 'spanning-tree loopguard default'),
    c(53, 'spanning-tree vlan <vlans> priority <n:0-61440>', { run(w, v) {
      if (!w.no && Number(v.n) % 4096) { w.say('% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440'); return true; }
      priority(w, vlanList(v.vlans)!, w.no ? null : Number(v.n));
      return true;
    } }),
    c(53, 'spanning-tree vlan <vlans> root (primary|secondary)', { run(w, v, _, words) {
      for (const id of vlanList(v.vlans)!) {
        const root = w.net.view.stp.get(w.dev.name)?.find(t => t.vlan === id)?.root, now = (root?.priority ?? 32768 + id) - id, mine = root?.port === null;
        priority(w, [id], w.no ? null : words.at(-1) === 'secondary' ? 28672 : mine && now <= 24576 ? now : now > 24576 ? 24576 : Math.max(0, now - 4096));
      }
      return true;
    } }),
    c(46, 'ipv6 nd raguard policy <word>', { run: open('raguard', v => `ipv6 nd raguard policy ${v.word}`) }),
  ]),
];
export const LEVELS = ['emergencies', 'alerts', 'critical', 'errors', 'warnings', 'notifications', 'informational', 'debugging'];
// VLANs given one after another add up on one line.
function merged(key: string, rank: number): Conf['run'] {
  return (w, v) => {
    const s = globals(w.dev), old = new Set(vlanList(value(s, key) ?? '') ?? []);
    for (const id of vlanList(v.vlans)!) if (w.no) old.delete(id); else old.add(id);
    if (old.size) put(s, { key, text: `${key} ${vlanText([...old].sort((a, b) => a - b))}`, rank }); else drop(s, line => line.key === key);
    return true;
  };
}
function priority(w: Work, ids: number[], value_: number | null) {
  const s = globals(w.dev), all = new Map<number, number>();
  for (const line of s.lines) { const m = /^spanning-tree vlan (\S+) priority (\d+)$/.exec(line.text); if (m) for (const id of vlanList(m[1])!) all.set(id, Number(m[2])); }
  for (const id of ids) if (value_ === null || value_ === 32768) all.delete(id); else all.set(id, value_);
  drop(s, line => /^spanning-tree vlan \S+ priority/.test(line.text));
  for (const p of new Set(all.values())) { const text = `spanning-tree vlan ${vlanText([...all].filter(([, q]) => q === p).map(([id]) => id).sort((a, b) => a - b))} priority ${p}`; put(s, { key: text, text, rank: 53 }); }
}

const DYNAMIC = (s: Section) => !['access', 'trunk'].includes(value(s, 'switchport mode') ?? '');
const address: Conf['run'] = (w, v) => {
  const [s] = w.at, name = s.head.slice(10);
  if (w.no) { drop(s, line => v.secondary ? line.text.includes(` ${v.ip} `) : line.text.startsWith('ip address')); put(s, { key: 'no ip address', text: 'no ip address', rank: 10 }); return true; }
  if (w.dev.spec.kind === 'switch' && !/Vlan|Loopback/.test(name) && !has(s, 'no switchport')) { w.say("% IP addresses may not be configured on L2 links."); return true; }
  if (name.includes('.') && !has(s, 'encapsulation')) { w.say('% Configuring IP routing on a LAN subinterface is only allowed if that\nsubinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,\nor ISL vLAN.'); return true; }
  const ip = parseIp(v.ip)!, length = lengthOf(parseIp(v.mask)!)!;
  if (!isHost(ip, length)) { w.say(ip === networkOf(ip, length) || length < 31 ? `Bad mask /${length} for address ${v.ip}` : `Not a valid host address - ${v.ip}`); return true; }
  for (const other of sections(w.dev, 'interface ')) if (other !== s) for (const line of other.lines) {
    const m = /^ip address (\d\S+) (\d\S+)/.exec(line.text); if (!m) continue;
    const theirs = parseIp(m[1])!, size = lengthOf(parseIp(m[2])!)!, least = Math.min(size, length);
    if (inNet(ip, theirs, least) && !has(other, 'shutdown')) { w.say(`% ${ipText(networkOf(ip, length))} overlaps with ${other.head.slice(10)}`); return true; }
  }
  drop(s, line => line.key === 'no ip address');
  put(s, { key: 'ip address', text: `ip address ${v.ip} ${v.mask}`, rank: 10 });
  delete w.dev.got[name];
  return true;
};
const six: Conf['run'] = (w, v, text) => { const [s] = w.at; if (!w.no) { if (text.endsWith('link-local')) drop(s, line => line.text.endsWith('link-local')); put(s, { key: text, text, rank: 60 }); return true; } if (text === 'ipv6 address') { drop(s, line => line.text.startsWith('ipv6 address')); return true; } };

const ospfIf = (pre: 'ip' | 'ipv6', rank: number): Conf[] => [
  c(rank, `${pre} ospf <n:1-65535> area <area=n:0-4294967295>`, { key: `${pre} ospf`, run(w, v, text) {
    if (pre === 'ipv6' && !w.no) { if (!has(globals(w.dev), 'ipv6 unicast-routing')) { w.say('% OSPFv3: IPv6 routing not enabled'); return true; } newSection(w.dev, `ipv6 router ospf ${v.n}`); }
    if (pre === 'ip' && !w.no) newSection(w.dev, `router ospf ${v.n}`);
    if (!w.no) { for (const s of w.at) put(s, { key: `${pre} ospf`, text, rank }); return true; }
  } }),
  c(rank - .4, `${pre} ospf network (point-to-point|broadcast)`, { key: `${pre} ospf network`, run(w, _, text) { if (text.endsWith('broadcast')) { for (const s of w.at) drop(s, line => line.key === `${pre} ospf network`); return true; } } }),
  c(rank - .3, `${pre} ospf priority <n:0-255>`, { key: `${pre} ospf priority` }), c(rank - .2, `${pre} ospf hello-interval <n:1-65535>`, { key: `${pre} ospf hello-interval` }),
  c(rank - .1, `${pre} ospf dead-interval <n:1-65535>`, { key: `${pre} ospf dead-interval` }), c(rank + .1, `${pre} ospf cost <n:1-65535>`, { key: `${pre} ospf cost` }),
];
const gate = (kind: 'standby' | 'vrrp', rank: number): Conf[] => [
  c(rank + .1, `${kind} <g=n:0-4095> ip <ip>`, { key: '3', run(w, v) { const [s] = w.at; if (w.no) return; const own = parseIp(value(s, 'ip address')?.split(' ')[0] ?? ''), mask = parseIp(value(s, 'ip address')?.split(' ')[1] ?? ''); if (own !== null && mask !== null && !inNet(parseIp(v.ip)!, own, lengthOf(mask)!)) { w.say(`% Address ${v.ip} is not in the subnet of the interface`); return true; } } }),
  c(rank + .3, `${kind} <g=n:0-4095> priority <n:0-255>`, { key: '3' }), c(rank + .4, `${kind} <g=n:0-4095> track <n:1-1000> [decrement <d=n:1-255>]`, { key: '4' }),
];
const INTERFACE: Conf[] = [
  c(1, 'description <line>', { key: 'description' }),
  c(10, 'ip address <ip> <mask>', { key: 'ip address', run: address }),
  c(11, 'ip address <ip> <mask> secondary', { run(w, v, text) { if (!w.no) { put(w.at[0], { key: text, text, rank: 11 }); return true; } } }),
  c(10, 'ip address dhcp', { run(w) { const [s] = w.at; drop(s, line => line.text.startsWith('ip address') || line.key === 'no ip address'); if (!w.no) { put(s, { key: 'ip address', text: 'ip address dhcp', rank: 10 }); w.net.changed(); w.net.lease(w.dev, s.head.slice(10)); } return true; } }),
  c(60, 'ipv6 address <prefix6> [eui-64]', { run: six }), c(60, 'ipv6 address <ip6> link-local', { run: six }), c(61, 'ipv6 enable'),
  c(90, 'shutdown', { run(w) { for (const s of w.at) { const name = s.head.slice(10); if (w.no) drop(s, line => line.key === 'shutdown'); else { put(s, { key: 'shutdown', text: 'shutdown', rank: 90 }); delete w.dev.down[name]; } if (name.startsWith('Port-channel')) for (const m of members(w.dev, name)) { if (w.no) drop(m, line => line.key === 'shutdown'); else put(m, { key: 'shutdown', text: 'shutdown', rank: 90 }); delete w.dev.down[m.head.slice(10)]; } if (!w.no) { w.dev.macs = w.dev.macs.filter(entry => entry.port !== name); if (w.dev.portSecurity[name]) w.dev.portSecurity[name].macs = []; } } return true; } }),
  c(40, 'speed (10|100|1000|auto)', { key: 'speed', run: auto('speed') }), c(41, 'duplex (auto|full|half)', { key: 'duplex', run: auto('duplex') }),
  c(5, 'bandwidth <n:1-10000000>', { key: 'bandwidth' }), c(12, 'ip mtu <n:68-1500>', { key: 'ip mtu' }),
  c(13, 'ip helper-address <ip>'), c(14, 'ip proxy-arp', { neg: true }),
  c(15, 'ip nat (inside|outside)', { key: 'ip nat' }), c(16, 'ip access-group <word> (in|out)', { key: 'ip access-group', run(w, v, _, words) { const way = words.at(-1)!; for (const s of w.at) if (w.no) drop(s, line => line.key === `ip access-group ${way}`); else put(s, { key: `ip access-group ${way}`, text: `ip access-group ${way} ${v.word}`, rank: 16 }); return true; } }),
  c(70, 'cdp enable', { neg: true }), c(71, 'lldp transmit', { neg: true }), c(71, 'lldp receive', { neg: true }),
  ...ospfIf('ip', 50), ...ospfIf('ipv6', 65),
  c(20, 'standby version <n:1-2>', { key: 'standby version', run(w, v) { if (v.n === '1') { drop(w.at[0], line => line.key === 'standby version'); return true; } } }),
  ...gate('standby', 20), c(20.35, 'standby <g=n:0-4095> preempt', {}),
  ...gate('vrrp', 22), c(22.35, 'vrrp <g=n:1-255> preempt', { neg: true }),
  c(75, 'channel-group <n:1-128> mode (active|passive|on|desirable|auto)', { key: 'channel-group', run(w, v, text, words) {
    if (/desirable|auto/.test(words.at(-1)!)) { w.say('% 練習用の環境では、PAgP（desirable・auto）は使えません。LACP の active・passive か on を使ってください。'); return true; }
    for (const s of w.at) {
      const name = s.head.slice(10);
      if (w.no) { drop(s, line => line.key === 'channel-group'); continue; }
      const head = `interface Port-channel${v.n}`;
      if (!section(w.dev, head)) {
        const po = newSection(w.dev, head);
        po.lines = s.lines.filter(line => /^(switchport|no switchport|no ip address|ip address)/.test(line.text) && !line.text.startsWith('switchport port-security')).map(line => ({ ...line }));
        w.say(`Creating a port-channel interface Port-channel ${v.n}\n`);
      }
      if (has(section(w.dev, head), 'no switchport') !== has(s, 'no switchport')) { w.say(`Command rejected (Port-channel${v.n}, ${shortName(name)}): Either port is L2 and port-channel is L3, or vice-versa`); return true; }
      put(s, { key: 'channel-group', text, rank: 75 });
    }
    return true;
  } }),
  ...on('switch', [
    c(8, 'switchport', { neg: true, run(w) { for (const s of w.at) { if (w.no) { drop(s, line => line.text.startsWith('switchport')); put(s, { key: 'no switchport', text: 'no switchport', rank: 8 }); if (!has(s, 'ip address')) put(s, { key: 'no ip address', text: 'no ip address', rank: 10 }); } else drop(s, line => line.key === 'no switchport' || line.key === 'ip address' || line.key === 'no ip address'); } return true; } }),
    c(30, 'switchport access vlan <vlan>', { key: 'switchport access vlan', run(w, v) { if (w.no) return; if (!w.net.vlans(w.dev).has(Number(v.vlan))) { w.say(`% Access VLAN does not exist. Creating vlan ${v.vlan}`); newSection(w.dev, `vlan ${v.vlan}`); } if (v.vlan === '1') { for (const s of w.at) drop(s, line => line.key === 'switchport access vlan'); return true; } } }),
    c(33, 'switchport mode (access|trunk)', { key: 'switchport mode' }), c(33, 'switchport mode dynamic (auto|desirable)', { key: 'switchport mode', run(w, _, text) { if (text.endsWith('auto')) { for (const s of w.at) drop(s, line => line.key === 'switchport mode'); return true; } } }),
    c(35, 'switchport voice vlan <vlan>', { key: 'switchport voice vlan', run(w, v) { if (!w.no && !w.net.vlans(w.dev).has(Number(v.vlan))) { w.say(`% Voice VLAN does not exist. Creating vlan ${v.vlan}`); newSection(w.dev, `vlan ${v.vlan}`); } } }),
    c(31, 'switchport trunk native vlan <vlan>', { key: 'switchport trunk native vlan', run(w, v) { if (v.vlan === '1') { for (const s of w.at) drop(s, line => line.key === 'switchport trunk native vlan'); return true; } } }),
    c(32, 'switchport trunk allowed vlan (<vlans>|all|none|add <more=vlans>|remove <less=vlans>|except <but=vlans>)', { key: 'switchport trunk allowed vlan', run(w, v, _, words) {
      for (const s of w.at) {
        const old = value(s, 'switchport trunk allowed vlan'), now = new Set(old === undefined ? vlanList('1-4094')! : old === 'none' ? [] : vlanList(old)!);
        let next: number[] | null = null;
        if (w.no || words.includes('all')) next = null;
        else if (words.includes('none')) next = [];
        else if (v.more) { for (const id of vlanList(v.more)!) now.add(id); next = [...now]; }
        else if (v.less) { for (const id of vlanList(v.less)!) now.delete(id); next = [...now]; }
        else if (v.but) next = vlanList('1-4094')!.filter(id => !vlanList(v.but)!.includes(id));
        else next = vlanList(v.vlans);
        if (next === null || next.length === 4094) drop(s, line => line.key === 'switchport trunk allowed vlan');
        else put(s, { key: 'switchport trunk allowed vlan', text: `switchport trunk allowed vlan ${next.length ? vlanText(next.sort((a, b) => a - b)) : 'none'}`, rank: 32 });
      }
      return true;
    } }),
    c(36, 'switchport nonegotiate', { run(w) { if (!w.no && DYNAMIC(w.at[0])) { w.say("Command rejected: Conflict between 'nonegotiate' and 'dynamic' status on this interface: " + shortName(w.at[0].head.slice(10))); return true; } } }),
    c(34.1, 'switchport port-security', { run(w) { if (!w.no) for (const s of w.at) if (DYNAMIC(s)) { w.say(`Command rejected: ${s.head.slice(10)} is a dynamic port.`); return true; } if (w.no) for (const s of w.at) { drop(s, line => line.key === 'switchport port-security'); delete w.dev.portSecurity[s.head.slice(10)]; } if (w.no) return true; for (const s of w.at) w.dev.macs = w.dev.macs.filter(entry => entry.port !== s.head.slice(10)); } }),
    c(34.2, 'switchport port-security maximum <n:1-4097>', { key: 'switchport port-security maximum', run(w, v) { if (v.n === '1') { for (const s of w.at) drop(s, line => line.key === 'switchport port-security maximum'); return true; } } }),
    c(34.3, 'switchport port-security violation (protect|restrict|shutdown)', { key: 'switchport port-security violation', run(w, _, text) { if (text.endsWith('shutdown')) { for (const s of w.at) drop(s, line => line.key === 'switchport port-security violation'); return true; } } }),
    c(34.4, 'switchport port-security mac-address sticky', { run(w) { for (const s of w.at) if (w.no) drop(s, line => line.text.startsWith('switchport port-security mac-address sticky')); else { put(s, { key: 'switchport port-security mac-address sticky', text: 'switchport port-security mac-address sticky', rank: 34.4 }); const state = w.dev.portSecurity[s.head.slice(10)]; for (const { mac } of state?.macs ?? []) { const text = `switchport port-security mac-address sticky ${mac.slice(0, 4)}.${mac.slice(4, 8)}.${mac.slice(8)}`; put(s, { key: text, text, rank: 34.5 }); } if (state) state.macs = []; } return true; } }),
    c(34.5, 'switchport port-security mac-address [sticky] <mac>'),
    c(34.6, 'switchport port-security aging time <n:0-1440>', { key: 'switchport port-security aging time' }),
    c(80, 'spanning-tree portfast [edge]', { text: () => 'spanning-tree portfast', run(w) { if (!w.no) { for (const s of w.at) w.say(`%Warning: portfast should only be enabled on ports connected to a single\n host. Connecting hubs, concentrators, switches, bridges, etc... to this\n interface  when portfast is enabled, can cause temporary bridging loops.\n Use with CAUTION\n\n%Portfast has been configured on ${s.head.slice(10)} but will only\n have effect when the interface is in a non-trunking mode.`); } } }),
    c(80, 'spanning-tree portfast (trunk|disable)', { text: (_, words) => words.join(' ') }),
    c(81, 'spanning-tree bpduguard (enable|disable)', { key: 'spanning-tree bpduguard' }), c(81, 'spanning-tree bpdufilter (enable|disable)', { key: 'spanning-tree bpdufilter' }),
    c(82, 'spanning-tree guard (root|loop|none)', { key: 'spanning-tree guard' }),
    c(83, 'spanning-tree cost <n:1-200000000>', { key: 'spanning-tree cost' }), c(83, 'spanning-tree port-priority <n:0-240>', { key: 'spanning-tree port-priority' }),
    c(84, 'spanning-tree vlan <vlan> cost <n:1-200000000>', { key: '4' }), c(84, 'spanning-tree vlan <vlan> port-priority <n:0-240>', { key: '4' }),
    c(85, 'ip dhcp snooping trust'), c(85, 'ip dhcp snooping limit rate <n:1-2048>', { key: 'ip dhcp snooping limit rate' }), c(7, 'ip arp inspection trust'),
    c(86, 'storm-control (broadcast|multicast|unicast) level <a=word> [<b=word>]', { key: '3', run(w, v, text, words) {
      if (w.no) return;
      const levels = [v.a, v.b].filter(Boolean).map(Number);
      if (levels.some(level => !(level >= 0 && level <= 100))) { w.say("% Invalid input detected at '^' marker."); return true; }
      for (const s of w.at) put(s, { key: words.slice(0, 3).join(' '), text: `${words.slice(0, 3).join(' ')} ${levels.map(level => level.toFixed(2)).join(' ')}`, rank: 86 });
      return true;
    } }),
    c(87, 'storm-control action (shutdown|trap)', { key: 'storm-control action' }),
    c(88, 'ipv6 nd raguard [attach-policy <word>]', { key: 'ipv6 nd raguard' }),
    c(6, 'power inline (auto|never|static)', { key: 'power inline', run(w, _, text) { if (text.endsWith('auto')) { for (const s of w.at) drop(s, line => line.key === 'power inline'); return true; } } }),
  ]),
];
const members = (dev: Device, po: string) => sections(dev, 'interface ').filter(s => value(s, 'channel-group')?.startsWith(`${po.slice(12)} `));
function auto(key: string): Conf['run'] { return (w, _, text) => { if (text.endsWith(' auto')) { for (const s of w.at) drop(s, line => line.key === key); return true; } }; }

const PROCESS = (seven: boolean): Conf[] => [
  c(1, 'router-id <ip>', { key: 'router-id', run(w, v, text) {
    const pid = w.at[0].head.split(' ').at(-1)!, slot = `${seven ? 'v6-' : ''}${pid}`, views = (seven ? w.net.view.ospf6 : w.net.view.ospf).get(w.dev.name);
    const mates = views?.find(x => x.pid === pid)?.links.some(link => link.neighbors.length);
    if (!mates) delete w.dev.rid[slot];
    else if (w.dev.rid[slot] !== parseIp(v.ip ?? '')) w.say(seven ? '% OSPFv3: Reload or use "clear ipv6 ospf process" command, for this to take effect' : '% OSPF: Reload or use "clear ip ospf process" command, for this to take effect');
    if (!w.no) { put(w.at[0], { key: 'router-id', text, rank: 1 }); return true; }
  } }),
  c(2, 'auto-cost reference-bandwidth <n:1-4294967>', { key: 'auto-cost reference-bandwidth', run(w, _v, text) { if (!w.no) { put(w.at[0], { key: 'auto-cost reference-bandwidth', text, rank: 2 }); w.say('% OSPF: Reference bandwidth is changed.\n        Please ensure reference bandwidth is consistent across all routers.'); return true; } } }),
  c(3, 'passive-interface (default|<if>)', { run(w, v, text) { const [s] = w.at, all = has(s, 'passive-interface default'); if (v.if && all) { if (w.no) put(s, { key: `no ${text}`, text: `no ${text}`, rank: 3 }); else drop(s, line => line.key === `no ${text}`); return true; } if (!v.if) drop(s, line => /^(no )?passive-interface/.test(line.text)); } }),
  c(5, 'default-information originate [always]', { key: 'default-information originate' }),
  c(6, 'distance <n:1-255>', { key: 'distance' }),
];
const TABLES: Record<Mode, Conf[]> = {
  config: GLOBAL, if: INTERFACE, range: INTERFACE,
  subif: [...INTERFACE.filter(entry => !entry.on), c(9, 'encapsulation dot1Q <vlan> [native]', { key: 'encapsulation' }), c(9, 'encapsulation dot1q <vlan> [native]', { key: 'encapsulation', text: (v, words) => `encapsulation dot1Q ${v.vlan}${words.at(-1) === 'native' ? ' native' : ''}` })],
  router: [...PROCESS(false), c(4, 'network <ip> <wild=ip> area <n:0-4294967295>', { run(w, v) { if (w.no) return; const wild = parseIp(v.wild)!, flip = lengthOf(wild) !== null && lengthOf(~wild >>> 0) === null ? ~wild >>> 0 : wild; const text = `network ${ipText((parseIp(v.ip)! & ~flip) >>> 0)} ${ipText(flip)} area ${v.n}`; drop(w.at[0], line => line.text.startsWith(`${text.split(' area')[0]} area`)); put(w.at[0], { key: text, text, rank: 4 }); return true; } })],
  router6: PROCESS(true),
  vlan: [c(1, 'name <word>', { key: 'name' }), c(2, 'state (active|suspend)', { run: () => true }), c(2, 'exit', {})],
  std: [c(1, `[<seq=n:1-2147483647>] (permit|deny) ${STD}`, { run: inside }), c(1, '[<seq=n:1-2147483647>] remark <line>', { run: inside }), c(1, '<seq=n:1-2147483647>', { run: inside })],
  ext: [...EXT.map(form => c(1, `[<seq=n:1-2147483647>] (permit|deny) ${form}`, { run: inside })), c(1, '[<seq=n:1-2147483647>] remark <line>', { run: inside }), c(1, '<seq=n:1-2147483647>', { run: inside })],
  dhcp: [c(1, 'network <ip> (<mask>|<length>)', { key: 'network', run(w, v) { if (w.no) return; const length = v.mask ? lengthOf(parseIp(v.mask)!)! : Number(v.length.slice(1)); put(w.at[0], { key: 'network', text: `network ${ipText(networkOf(parseIp(v.ip)!, length))} ${ipText(maskOf(length))}`, rank: 1 }); return true; } }),
    c(2, 'default-router <ip> [<b=ip>]', { key: 'default-router' }), c(3, 'dns-server <ip> [<b=ip>]', { key: 'dns-server' }), c(4, 'domain-name <word>', { key: 'domain-name' }), c(5, 'lease (infinite|<n:0-365> [<h=n:0-23>] [<m=n:0-59>])', { key: 'lease' })],
  line: [c(1, 'exec-timeout <n:0-35791> [<s=n:0-2147483>]', { key: 'exec-timeout', text: v => `exec-timeout ${v.n} ${v.s ?? 0}` }), c(2, 'password <line>', { key: 'password', run(w, v) { if (w.no) return; for (const s of w.at) put(s, { key: 'password', text: `password ${hidden(w, v.line)}`, rank: 2 }); return true; } }),
    c(3, 'logging synchronous'), c(4, 'login [local]', { key: 'login', run(w, _, text) { for (const s of w.at) { drop(s, line => /^(no )?login/.test(line.text)); if (w.no) put(s, { key: 'no login', text: 'no login', rank: 4 }); else put(s, { key: 'login', text, rank: 4 }); if (!w.no && text === 'login' && !has(s, 'password')) w.say(`% Login disabled on line ${s.head.includes('con') ? 0 : 1}, until 'password' is set`); } return true; } }),
    c(4, 'login authentication <word>', { key: 'login authentication' }), c(0, 'access-class <word> (in|out)', { key: 'access-class', run(w, v, _, words) { for (const s of w.at) if (w.no) drop(s, line => line.key.startsWith('access-class')); else put(s, { key: `access-class ${words.at(-1)}`, text: `access-class ${words.at(-1)} ${v.word}`, rank: 0 }); return true; } }),
    c(5, 'transport input (all|none|ssh|telnet|ssh telnet|telnet ssh)', { key: 'transport input', text: (_, words) => words.slice(2).sort((a, b) => a > b ? -1 : 1).join(' ').replace(/^/, 'transport input ') }), c(6, 'privilege level <n:0-15>', { key: 'privilege level' })],
  radius: [c(1, 'address ipv4 <ip> [auth-port <a=n:1-65535> acct-port <b=n:1-65535>]', { key: 'address ipv4', text: v => `address ipv4 ${v.ip} auth-port ${v.a ?? 1645} acct-port ${v.b ?? 1646}` }), c(2, 'key <word>', { key: 'key' })],
  tacacs: [c(1, 'address ipv4 <ip>', { key: 'address ipv4' }), c(2, 'key <word>', { key: 'key' })],
  group: [c(1, 'server name <word>')],
  raguard: [c(1, 'device-role (host|router|switch|monitor)', { key: 'device-role' })], track: [],
};
const grammars = new Map<string, Grammar<Conf>>();
export function grammarOf(mode: Mode, dev: Device): Grammar<Conf> {
  const id = `${mode} ${dev.spec.kind}`;
  let g = grammars.get(id);
  if (!g) { g = new Grammar<Conf>(); for (const entry of TABLES[mode]) if (!entry.on || entry.on === dev.spec.kind) g.add(entry.pattern, entry); grammars.set(id, g); }
  return g;
}

// Carries out one line already read. `short`: it stopped early, after "no".
export function perform(entry: Conf | undefined, w: Work, text: string, words: string[], v: Values) {
  // A numbered list goes as a whole, whichever of its lines is named.
  const list = w.no && /^access-list (\d+)/.exec(text);
  if (list) { for (const kind of ['standard', 'extended']) removeSection(w.dev, `ip access-list ${kind} ${list[1]}`); return; }
  if (!entry) { for (const s of w.at) if (!drop(s, line => line.text === text || line.text.startsWith(`${text} `))) removeSection(w.dev, text); return; }
  const line = entry.text?.(v, words) ?? text;
  // What is set on a bundle is set on its ports.
  const copy = () => { for (const s of w.at) if (s.head.startsWith('interface Port-channel') && /^(no )?switchport/.test(line)) for (const m of members(w.dev, s.head.slice(10))) { m.lines = m.lines.filter(old => !old.text.startsWith('switchport')); for (const old of s.lines) if (old.text.startsWith('switchport')) put(m, { ...old }); } };
  if (entry.run?.(w, v, line, words)) { copy(); return; }
  const id = entry.key === undefined ? line : /^\d$/.test(entry.key) ? line.split(' ').slice(0, Number(entry.key)).join(' ') : entry.key;
  for (const s of w.at) {
    if (entry.neg) { drop(s, old => old.key === id || old.key === `no ${id}`); if (w.no) put(s, { key: `no ${id}`, text: `no ${id}`, rank: entry.rank }); else if (line !== id) put(s, { key: id, text: line, rank: entry.rank }); }
    else if (w.no) drop(s, old => old.key === id || old.text === line || old.text.startsWith(`${line} `));
    else put(s, { key: id, text: line, rank: entry.rank });
  }
  copy();
}

// The configuration a device comes with.
export function factory(dev: Device) {
  const { kind } = dev.spec;
  if (kind !== 'router' && kind !== 'switch') return;
  dev.run = [{ head: '', lines: [{ key: 'hostname', text: `hostname ${dev.name}`, rank: 10 }] }];
  if (kind === 'switch') for (const text of ['spanning-tree mode rapid-pvst']) put(globals(dev), { key: 'spanning-tree mode', text, rank: 50 });
  for (const port of dev.ports) dev.run.push({ head: `interface ${port}`, lines: kind === 'router' ? [{ key: 'no ip address', text: 'no ip address', rank: 10 }, { key: 'shutdown', text: 'shutdown', rank: 90 }] : [] });
  if (kind === 'switch') dev.run.push({ head: 'interface Vlan1', lines: [{ key: 'no ip address', text: 'no ip address', rank: 10 }, { key: 'shutdown', text: 'shutdown', rank: 90 }] });
  dev.run.push({ head: 'line con 0', lines: [] }, { head: 'line vty 0 4', lines: [{ key: 'login', text: 'login', rank: 4 }] }, { head: 'line vty 5 15', lines: [{ key: 'login', text: 'login', rank: 4 }] });
}
const HEADS: [string, number][] = [['aaa group', 17], ['ip dhcp pool', 37], ['ipv6 nd raguard', 46], ['track', 62], ['vlan', 75], ['interface', 79], ['router ospf', 90], ['ip access-list', 101.5], ['ipv6 router ospf', 104], ['tacacs server', 115], ['radius server', 116], ['line', 130]];
const headRank = (head: string) => HEADS.find(([start]) => head.startsWith(start))![1];
const order = (head: string) => { if (!head.startsWith('interface')) return head.startsWith('vlan') ? Number(head.slice(5)) : 0; const name = head.slice(10), kind = ['Loopback', 'Port-channel', 'GigabitEthernet', 'Vlan'].findIndex(k => name.startsWith(k)); return kind * 1e9 + name.replace(/^\D+/, '').split(/[/.]/).reduce((sum, n, i) => sum + Number(n) * [1e6, 1e4, 1e2, .001][i], 0); };
export const sectionLines = (s: Section) => [...s.lines].sort((a, b) => a.rank - b.rank).map(line => line.text.replace(/^(ip access-group|access-class) (in|out) (\S+)$/, '$1 $3 $2').replace(/^(standby version|standby \d+|vrrp \d+)/, '$1'));
// The lines of `show running-config`.
export function written(run: Section[]): string[] {
  const parts: { rank: number; order: number; lines: string[] }[] = [];
  for (const line of [...run[0].lines].sort((a, b) => a.rank - b.rank)) parts.push({ rank: line.rank, order: 0, lines: [line.text] });
  for (const s of run.slice(1)) parts.push({ rank: headRank(s.head), order: order(s.head), lines: [s.head.replace('interface Vlan', 'interface Vlan'), ...sectionLines(s).map(text => ` ${text}`)] });
  parts.sort((a, b) => a.rank - b.rank || a.order - b.order);
  const out: string[] = [];
  let last = -1;
  for (const part of parts) { if ((part.lines.length > 1 || Math.floor(part.rank / 10) !== Math.floor(last / 10) || headed(part.lines[0])) && out.at(-1) !== '!') out.push('!'); out.push(...part.lines); last = part.rank; if (headed(part.lines[0])) out.push('!'); }
  if (out.at(-1) !== '!') out.push('!');
  return out;
}
const headed = (text: string) => /^(interface|vlan|router|ipv6 router|ip access-list|ip dhcp pool|track|radius server|tacacs server|aaa group|ipv6 nd raguard)/.test(text);
