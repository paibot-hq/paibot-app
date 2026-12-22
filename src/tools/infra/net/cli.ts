// A console of a practice device: what is typed goes in a line at a time, what the screen shows comes back. Nothing waits for time.
import { Grammar, type Failure, type Values } from './grammar.ts';
import { drop, globals, has, isHostKind, isNetwork, section, sections, value, type Device, type Section } from './device.ts';
import { factory, grammarOf, MODES, passwordOf, perform, written, type Mode, type Work } from './config.ts';
import * as show from './show.ts';
import { hostCommand, hostPrompt, resolveName, trace } from './host.ts';
import { ipText, ip6Text, parseIp, parseIp6, parseMac } from './ip.ts';
import type { Net } from './net.ts';
import { helpOf } from './help.ts';
import { md5 } from '../shell/commands/text-digest.ts';

interface Frame { dev: Device; kind: 'ios' | 'host'; level: number; mode: Mode | null; at: Section[]; console: boolean; user?: string; from?: number }
interface Ask { prompt: string; secret: boolean; next: (line: string) => string | void }
interface Exec { pattern: string; level?: 1; run: (s: Session, v: Values, text: string, words: string[]) => string | void }

const x = (pattern: string, run: Exec['run'], level?: 1): Exec => ({ pattern, run, ...(level && { level }) });
const S = (pattern: string, run: (net: Net, dev: Device, v: Values) => string, level: 1 | undefined = 1): Exec => x(`show ${pattern}`, (s, v) => run(s.net, s.top.dev, v), level);
const onSwitch = (run: (net: Net, dev: Device, v: Values) => string) => (net: Net, dev: Device, v: Values) => dev.spec.kind === 'switch' ? run(net, dev, v) : '';

const EXEC: Exec[] = [
  x('enable', s => s.enable(), 1), x('disable', s => { s.top.level = 1; }), x('exit', s => s.leave(), 1), x('logout', s => s.leave(), 1), x('quit', s => s.leave(), 1),
  x('configure terminal', s => { s.top.mode = 'config'; s.top.at = []; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
  x('configure', s => { s.ask('Configuring from terminal, memory, or network [terminal]? ', () => { s.top.mode = 'config'; s.top.at = []; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }); }),
  x('ping', s => s.wizard(), 1), x('ping [ip] <word> [source (<if>|<from=ip>)] [repeat <n>] [size <size=n>]', (s, v) => s.ping(v.word, v), 1), x('ping [ip] <word> repeat <n> source (<if>|<from=ip>)', (s, v) => s.ping(v.word, v), 1),
  x('ping ipv6 <word> [source (<if>|<from=ip6>)] [repeat <n>]', (s, v) => s.ping6(v.word, v), 1),
  x('traceroute [ip] <word> [source (<if>|<from=ip>)] [numeric]', (s, v) => s.traceroute(v.word, v), 1), x('traceroute ipv6 <word>', (s, v) => s.trace6(v.word), 1),
  x('ssh -l <user=word> [-p <n>] <word>', (s, v) => s.connect(v.user, v.word, 22), 1), x('telnet <word>', (s, v) => s.connect(null, v.word, 23), 1),
  x('copy running-config startup-config', s => { s.ask('Destination filename [startup-config]? ', () => s.save()); }), x('write [memory]', s => s.save()),
  x('copy startup-config running-config', s => { s.ask('Destination filename [running-config]? ', () => s.merge(written(s.top.dev.saved ?? []).join('\n'))); }),
  x('configure replace <word> [force]', (s, v, text) => { const name = v.word.replace(/^flash:\/?/, ''), data = s.top.dev.files[name]; if (data === undefined) return `%Error opening ${v.word} (No such file or directory)`; const go = () => { s.swap(data); return 'Total number of passes: 1\nRollback Done'; }; if (text.endsWith(' force')) return go(); s.ask('This will apply all necessary additions and deletions\nto replace the current running configuration with the\ncontents of the specified configuration file, which is\nassumed to be a complete configuration, not a partial\nconfiguration. Enter Y if you are sure you want to proceed. ? [no]: ', line => /^y/i.test(line) ? go() : '')
  }),
  x('copy (running-config|startup-config) <to=word>', (s, v, _, words) => s.copyOut(words[1], v.to)), x('copy <from=word> <to=word>', (s, v) => s.copy(v.from, v.to)),
  x('dir [<word>]', s => s.dir()), x('delete <word>', (s, v) => { const name = v.word.replace(/^flash:\/?/, ''); s.ask(`Delete filename [${name}]? `, () => { s.ask(`Delete flash:/${name}? [confirm]`, () => { if (!(name in s.top.dev.files)) return `%Error deleting flash:/${name} (No such file or directory)`; delete s.top.dev.files[name]; }); }); }),
  x('more <word>', (s, v) => { const name = v.word.replace(/^flash:\/?/, ''); return s.top.dev.files[name] ?? `%Error opening ${v.word} (No such file or directory)`; }),
  x('verify /md5 <word> [<sum=word>]', (s, v) => { const name = v.word.replace(/^flash:\/?/, ''), data = s.top.dev.files[name]; if (data === undefined) return `%Error verifying flash:/${name} (No such file or directory)`; const sum = md5(unescape(encodeURIComponent(data))); return `.............Done!\nverify /md5 (flash:${name}) = ${sum}${v.sum ? v.sum.toLowerCase() === sum ? `\nVerified (flash:${name}) = ${sum}` : `\n%Error verifying flash:${name}\nComputed signature  = ${sum}\nSubmitted signature = ${v.sum}` : ''}`; }),
  x('erase startup-config', s => { s.ask('Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]', () => { s.top.dev.saved = null; return '[OK]\nErase of nvram: complete'; }); }), x('write erase', s => { s.ask('Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]', () => { s.top.dev.saved = null; return '[OK]\nErase of nvram: complete'; }); }),
  x('reload', s => { const go = () => { s.ask('Proceed with reload? [confirm]', () => s.reload()); }; if (JSON.stringify(s.top.dev.saved) !== JSON.stringify(s.top.dev.run)) s.ask('\nSystem configuration has been modified. Save? [yes/no]: ', line => { const out = /^y/i.test(line) ? s.save() : undefined; go(); return out; }); else go(); }),
  x('clear ip ospf [<n>] process', s => { s.ask('Reset ALL OSPF processes? [no]: ', line => { if (/^y/i.test(line)) s.restart(false); }); }), x('clear ipv6 ospf [<n>] process', s => { s.ask('Reset ALL OSPFv3 processes? [no]: ', line => { if (/^y/i.test(line)) s.restart(true); }); }),
  x('clear arp-cache', s => { s.top.dev.arp = []; }), x('clear mac address-table dynamic', s => { s.top.dev.macs = []; }), x('clear ip nat translation *', s => { s.top.dev.nat = []; }), x('clear ip dhcp binding (*|<ip>)', (s, v) => { const { dev } = s.top; dev.leases = v.ip ? dev.leases.filter(e => ipText(e.ip) !== v.ip) : []; }),
  x('clear counters [<if>]', s => { s.ask('Clear "show interface" counters on all interfaces [confirm]', () => { s.top.dev.counters = {}; }); }), x('clear access-list counters [<word>]', s => { s.top.dev.hits = {}; }), x('clear ip access-list counters [<word>]', s => { s.top.dev.hits = {}; }), x('clear logging', s => { s.ask('Clear logging buffer [confirm]', () => { s.top.dev.log = []; }); }), x('clear ip dhcp snooping binding *', s => { s.top.dev.snoop = []; }),
  x('clear port-security (all|dynamic|sticky|configured)', (s, _v, text) => { const { dev } = s.top; for (const state of Object.values(dev.portSecurity)) state.macs = []; if (/sticky|all/.test(text)) for (const i of sections(dev, 'interface ')) drop(i, line => line.key.startsWith('switchport port-security mac-address sticky ')); }),
  x('terminal length <n>', () => undefined, 1), x('terminal monitor', () => undefined), x('terminal no monitor', () => undefined), x('terminal history size <n>', () => undefined, 1), x('undebug all', () => 'All possible debugging has been turned off'),
  x('debug <line>', () => '% 練習用の環境では、debug は使えません。show コマンドで調べてください。'),
  x('show running-config', s => show.running(s.net, s.top.dev)), x('show running-config interface <if>', (s, v) => show.running(s.net, s.top.dev, v.if)), x('show startup-config', s => show.startup(s.top.dev)),
  S('version', show.version), S('clock', net => net.time(false).replace(' UTC', '.137 UTC')), x('show history', s => s.history.slice(-10).map(line => `  ${line}`).join('\n'), 1), x('show privilege', s => `Current privilege level is ${s.top.level}`, 1),
  x('show users', s => ['    Line       User       Host(s)              Idle       Location', ...(s.top.console ? ['*  0 con 0                idle                 00:00:00   '] : [`*  2 vty 0     ${(s.top.user ?? '').padEnd(10)} idle                 00:00:00 ${ipText(s.top.from ?? 0)}`]), '', '  Interface    User               Mode         Idle     Peer Address'].join('\n'), 1),
  S('ip interface brief', (n, d) => show.ipBrief(n, d)), S('ip interface <if>', (n, d, v) => show.ipInterface(n, d, v.if)), S('ip interface', (n, d) => show.ipInterface(n, d)), S('ip interface brief <if>', (n, d, v) => show.ipBrief(n, d, v.if)),
  S('interfaces', (n, d) => show.interfaces(n, d)), S('interfaces <if>', (n, d, v) => show.interfaces(n, d, v.if)), S('interfaces description', show.description),
  S('interfaces status', onSwitch((n, d) => show.status(n, d))), S('interfaces <if> status', onSwitch((n, d, v) => show.status(n, d, v.if))), S('interfaces status err-disabled', onSwitch(show.errDisabled)), S('interfaces trunk', onSwitch(show.trunks)), S('interfaces switchport', onSwitch((n, d) => show.switchport(n, d))), S('interfaces <if> switchport', onSwitch((n, d, v) => show.switchport(n, d, v.if))), S('interfaces counters errors', onSwitch(show.counterErrors)),
  S('vlan', onSwitch((n, d) => show.vlans(n, d, true))), S('vlan brief', onSwitch((n, d) => show.vlans(n, d, false))), S('vlan id <vlan>', onSwitch((n, d, v) => n.vlans(d).has(Number(v.vlan)) ? show.vlans(n, d, false).split('\n').filter((line, i) => i < 3 || line.startsWith(`${v.vlan} `)).join('\n') : `VLAN id ${v.vlan} not found in current VLAN database`)),
  ...['mac address-table', 'mac address-table dynamic', 'mac address-table secure'].map(p => S(p, onSwitch((n, d) => show.macTable(n, d, {})))), S('mac address-table [dynamic] interface <if>', onSwitch((n, d, v) => show.macTable(n, d, { port: v.if }))), S('mac address-table [dynamic] vlan <vlan>', onSwitch((n, d, v) => show.macTable(n, d, { vlan: Number(v.vlan) }))), S('mac address-table [dynamic] address <mac>', onSwitch((n, d, v) => show.macTable(n, d, { mac: parseMac(v.mac)! }))),
  S('etherchannel summary', show.etherchannel), S('spanning-tree', onSwitch((n, d) => show.spanning(n, d, {}))), S('spanning-tree vlan <vlans>', onSwitch((n, d, v) => show.spanning(n, d, { vlan: v.vlans }))), S('spanning-tree root', onSwitch((n, d) => show.spanning(n, d, { root: true }))), S('spanning-tree interface <if>', onSwitch((n, d, v) => show.spanning(n, d, { port: v.if }))), S('spanning-tree summary', onSwitch(show.spanningSummary)),
  S('spanning-tree inconsistentports', onSwitch((n, d) => { const rows = n.view.stp.get(d.name)!.flatMap(t => t.ports.filter(p => p.state === 'BKN').map(p => `VLAN${String(t.vlan).padStart(4, '0').padEnd(17)} ${p.port.name.padEnd(24)} ${p.note === '*ROOT_Inc' ? 'Root Inconsistent' : 'Port VLAN ID Mismatch'}`)); return ['', 'Name                 Interface                Inconsistency', '-------------------- ------------------------ ------------------', ...rows, '', `Number of inconsistent ports (segments) in the system : ${rows.length}`].join('\n'); })),
  S('cdp neighbors', (n, d) => show.cdp(n, d, false)), S('cdp neighbors detail', (n, d) => show.cdp(n, d, true)), S('cdp', (_, d) => has(globals(d), 'no cdp run') ? '% CDP is not enabled' : 'Global CDP information:\n        Sending CDP packets every 60 seconds\n        Sending a holdtime value of 180 seconds\n        Sending CDPv2 advertisements is  enabled'),
  S('lldp neighbors', (n, d) => show.lldp(n, d, false)), S('lldp neighbors detail', (n, d) => show.lldp(n, d, true)), S('lldp', (_, d) => has(globals(d), 'lldp run') ? 'Global LLDP Information:\n    Status: ACTIVE\n    LLDP advertisements are sent every 30 seconds\n    LLDP hold time advertised is 120 seconds\n    LLDP interface reinitialisation delay is 2 seconds' : '% LLDP is not enabled'),
  S('ip route', (n, d) => show.routes(n, d)), ...(['static', 'ospf', 'connected', 'local'] as const).map(w => S(`ip route ${w}`, (n, d) => show.routes(n, d, w))), S('ip route <ip> [<mask>]', (n, d, v) => show.routeTo(n, d, parseIp(v.ip)!, v.mask ? parseIp(v.mask)! : undefined)),
  S('ipv6 route', (n, d) => show.routes6(n, d)), ...(['static', 'ospf', 'connected', 'local'] as const).map(w => S(`ipv6 route ${w}`, (n, d) => show.routes6(n, d, w))), S('ipv6 interface brief', show.ipv6Brief), S('ipv6 interface', (n, d) => show.ipv6Interface(n, d)), S('ipv6 interface <if>', (n, d, v) => show.ipv6Interface(n, d, v.if)), S('ipv6 neighbors', (_, d) => show.nd(d)),
  S('arp', show.arp), S('ip arp', show.arp), S('ip protocols', show.protocols), S('ip ospf', show.ospf), S('ip ospf neighbor', (n, d) => show.ospfNeighbors(n, d, false)), S('ip ospf interface brief', (n, d) => show.ospfBrief(n, d, false)), S('ip ospf interface', (n, d) => show.ospfInterface(n, d, false)), S('ip ospf interface <if>', (n, d, v) => show.ospfInterface(n, d, false, v.if)),
  S('ipv6 ospf neighbor', (n, d) => show.ospfNeighbors(n, d, true)), S('ipv6 ospf interface brief', (n, d) => show.ospfBrief(n, d, true)), S('ipv6 ospf interface', (n, d) => show.ospfInterface(n, d, true)), S('ipv6 ospf interface <if>', (n, d, v) => show.ospfInterface(n, d, true, v.if)),
  S('standby', (n, d) => show.standby(n, d, false)), S('standby brief', (n, d) => show.standby(n, d, true)), S('vrrp', (n, d) => show.vrrp(n, d, false)), S('vrrp brief', (n, d) => show.vrrp(n, d, true)), S('track', show.track),
  S('access-lists', (_, d) => show.accessLists(d)), S('access-lists <word>', (_, d, v) => show.accessLists(d, v.word)), S('ip access-lists', (_, d) => show.accessLists(d)), S('ip access-lists <word>', (_, d, v) => show.accessLists(d, v.word)),
  S('ip nat translations', show.nat), S('ip nat statistics', show.natStatistics), S('ip dhcp conflict', () => 'IP address        Detection method   Detection time          VRF'), S('ip dhcp binding', (_, d) => show.dhcpBinding(d)), S('ip dhcp pool', show.dhcpPool), S('ip dhcp snooping', onSwitch(show.snooping)), S('ip dhcp snooping binding', onSwitch((_, d) => show.snoopBinding(d))), S('ip arp inspection', onSwitch((_, d) => show.inspection(d))), S('ip arp inspection vlan <vlans>', onSwitch((_, d) => show.inspection(d))), S('ip arp inspection interfaces', onSwitch((_, d) => show.inspectionPorts(d))),
  S('port-security', onSwitch((n, d) => show.portSecurity(n, d))), S('port-security interface <if>', onSwitch((n, d, v) => show.portSecurity(n, d, v.if))), S('port-security address', onSwitch(show.portSecurityAddress)), S('storm-control', onSwitch(show.storm)), S('ipv6 nd raguard policy <word>', onSwitch((_, d, v) => show.raguard(d, v.word))),
  S('power inline', onSwitch(show.power)), S('ip ssh', (_, d) => show.sshState(d)), S('ssh', () => '%No SSHv2 server connections running.'), S('logging', (_, d) => show.logging(d)), S('snmp community', (_, d) => show.snmp(d)), S('errdisable recovery', onSwitch((_, d) => { const g = globals(d); return ['ErrDisable Reason            Timer Status', '-----------------            --------------', ...['arp-inspection', 'bpduguard', 'dhcp-rate-limit', 'psecure-violation', 'storm-control'].map(cause => `${cause.padEnd(28)} ${has(g, `errdisable recovery cause ${cause}`) || has(g, 'errdisable recovery cause all') ? 'Enabled' : 'Disabled'}`), '', `Timer interval: ${value(g, 'errdisable recovery interval') ?? 300} seconds`].join('\n'); })),
  x('show flash:', s => s.dir()), S('hosts', (_, d) => `Default domain is ${value(globals(d), 'ip domain name') ?? 'not set'}\nName servers are ${value(globals(d), 'ip name-server') ?? '255.255.255.255'}`),
  x('show aaa servers', s => sections(s.top.dev, 'radius server ').map((r, i) => `RADIUS: id ${i + 1}, priority ${i + 1}, host ${value(r, 'address ipv4')?.split(' ')[0]}, auth-port ${value(r, 'address ipv4')?.split(' ')[2]}, acct-port ${value(r, 'address ipv4')?.split(' ')[4]}, hostname ${r.head.slice(14)}\n     State: current UP, duration 720s, previous duration 0s`).join('\n')), x('show tacacs', s => sections(s.top.dev, 'tacacs server ').map(r => `\nTacacs+ Server -  public  :\n               Server name: ${r.head.slice(14)}\n            Server address: ${value(r, 'address ipv4')}\n               Server port: 49`).join('\n')),
];
const grammars = new Map<string, Grammar<Exec>>();
function execGrammar(level: number): Grammar<Exec> {
  const id = level > 1 ? 'priv' : 'user';
  let g = grammars.get(id);
  if (!g) { g = new Grammar<Exec>(); for (const e of EXEC) if (level > 1 || e.level === 1) g.add(e.pattern, e); grammars.set(id, g); }
  return g;
}

export class Session {
  net: Net; home: Device; frames: Frame[] = []; pending: Ask | null = null; history: string[] = [];
  // The last command as IOS understood it, whatever was cut short, for a lab's checks.
  understood = ''; private heard = 0; private say: string[] = [];
  constructor(net: Net, dev: Device) {
    this.net = net; this.home = dev;
    this.frames = [this.frame(dev, true)];
    this.heard = dev.log.length;
    if (isNetwork(dev) && this.locked(dev, 'con')) this.login(dev, 'con');
  }
  private frame(dev: Device, console: boolean): Frame { return { dev, kind: isNetwork(dev) ? 'ios' : 'host', level: 1, mode: null, at: [], console }; }
  get top() { return this.frames.at(-1)!; }
  get prompt(): string {
    if (this.pending) return this.pending.prompt;
    const f = this.top;
    if (f.kind === 'host') return hostPrompt(f.dev);
    return `${(value(globals(f.dev), 'hostname') ?? 'Router').slice(0, f.mode ? 20 : 63)}${f.mode ? `(${MODES[f.mode]})` : ''}${f.level > 1 ? '#' : '>'}`;
  }
  waiting(): string | null { return this.pending?.prompt ?? null; }
  get secret() { return this.pending?.secret ?? false; }
  ask(prompt: string, next: Ask['next'], secret = false) { this.pending = { prompt, secret, next }; }

  input(raw: string): string {
    const line = raw.replace(/\s+$/, '');
    const seconds = 4; this.net.data.clock += seconds;
    this.say = []; this.understood = '';
    let out = '';
    if (this.pending) { const { next } = this.pending; this.pending = null; out = next(line) ?? ''; }
    else if (line.trim()) { if (this.history.at(-1) !== line) this.history.push(line); out = this.top.kind === 'host' ? this.host(line) : this.ios(line); }
    this.net.tell();
    return this.spoken(out);
  }
  // Ctrl+Z ends configuration; Ctrl+C gives up what was being asked.
  key(name: 'C-z' | 'C-c'): string {
    if (this.pending) { this.pending = null; return ''; }
    if (this.top.mode) { this.top.mode = null; this.top.at = []; this.configured(); this.net.tell(); return this.spoken(''); }
    return '';
  }
  // What came out, with the messages the console shows by itself.
  private spoken(out: string): string {
    const text = [...this.say, ...(out ? [out] : [])].join('\n'), { dev } = this.frames[0];
    this.say = [];
    let messages: string[] = [];
    if (isNetwork(dev)) { const g = globals(dev); if (this.heard > dev.log.length) this.heard = 0; if (this.frames.length === 1 && !has(g, 'no logging console')) messages = dev.log.slice(this.heard).filter(line => show.severity(line) <= show.levelOf(value(g, 'logging console'))); this.heard = dev.log.length; }
    return [text, ...messages].filter(part => part !== '').map(part => `${part}\n`).join('');
  }
  private host(line: string): string {
    if (/^(cls|clear)$/i.test(line.trim())) return '\x1b[2J';
    if (/^(exit|logout)$/i.test(line.trim()) && this.frames.length > 1) return this.leave() ?? '';
    this.understood = line.trim().replace(/\s+/g, ' ');
    return hostCommand({ net: this.net, dev: this.top.dev, connect: (user, dst, port) => this.connect(user, dst, port) ?? '' }, line);
  }

  private wrong(failure: Failure, line: string): string {
    if (failure.error === 'incomplete') return '% Incomplete command.\n';
    if (failure.error === 'ambiguous') return `% Ambiguous command:  "${line.trim()}"`;
    return `${' '.repeat(this.promptWas.length + failure.at)}^\n% Invalid input detected at '^' marker.\n`;
  }
  private promptWas = '';
  private ios(raw: string): string {
    const f = this.top;
    this.promptWas = this.prompt;
    if (raw.trim().startsWith('!')) return '';
    if (!f.mode) return this.exec(raw, f.level, raw.length - raw.trimStart().length);
    const lead = raw.length - raw.trimStart().length, line = raw.trim();
    const special = /^do\s+/i.exec(line);
    if (special) return this.exec(line.slice(special[0].length), 15, lead + special[0].length);
    if (/^(end)$/i.test(line)) { f.mode = null; f.at = []; this.understood = 'end'; this.configured(); return ''; }
    if (/^(ex|exi|exit)$/i.test(line)) { this.understood = 'exit'; if (f.mode === 'config') { f.mode = null; this.configured(); } else { f.mode = 'config'; f.at = []; } return ''; }
    if (/^sh(o|ow)?\s/i.test(line)) return `${' '.repeat(this.promptWas.length + lead)}^\n% Invalid input detected at '^' marker.\n`;
    const no = /^(no|default)\s+/i.exec(line), body = no ? line.slice(no[0].length) : line;
    const read = (mode: Mode) => { const g = grammarOf(mode, f.dev), full = g.match(body); return 'error' in full && no && full.error !== 'ambiguous' ? (() => { const cut = g.match(body, true); return 'error' in cut ? full : cut; })() : full; };
    let mode = f.mode, result = read(mode);
    if ('error' in result && mode !== 'config') { const wider = read('config'); if (!('error' in wider)) { mode = 'config'; result = wider; } }
    if ('error' in result) return this.wrong(result.error === 'invalid' ? { error: 'invalid', at: result.at + lead + (no?.[0].length ?? 0) } : result, line);
    this.understood = `${no ? 'no ' : ''}${result.text}`;
    const work: Work = { net: this.net, dev: f.dev, at: mode === 'config' ? [globals(f.dev)] : f.at, no: Boolean(no), reset: /^default/i.test(no?.[1] ?? ''), say: text => this.say.push(text), enter: (next, at) => { f.mode = next; f.at = at; }, ask: (prompt, next, secret) => this.ask(prompt, answer => { next(answer); return undefined; }, secret) };
    if (mode === 'config') { f.mode = 'config'; f.at = []; }
    perform(result.command, work, result.text, result.words, result.values);
    this.net.changed();
    this.settle();
    return '';
  }
  // Clients that were waiting for an address ask again when something changed.
  private settle() {
    const { net } = this;
    for (const dev of net.data.devices) {
      if (isHostKind(dev) && dev.spec.ip === 'dhcp' && !dev.got.eth0 && net.l3(dev)[0]?.up) net.lease(dev, 'eth0');
      if (isNetwork(dev)) for (const s of sections(dev, 'interface ')) if (value(s, 'ip address') === 'dhcp' && !dev.got[s.head.slice(10)] && net.l3(dev, s.head.slice(10))[0]?.up) net.lease(dev, s.head.slice(10));
    }
  }
  private configured() { this.net.note(this.top.dev, `%SYS-5-CONFIG_I: Configured from console by ${this.top.console ? 'console' : `${this.top.user ?? 'vty0'} on vty0 (${ipText(this.top.from ?? 0)})`}`); }

  private exec(raw: string, level: number, lead: number): string {
    const [line, ...pipe] = raw.trim().split(/\s*\|\s*/), result = execGrammar(level).match(line);
    if ('error' in result) {
      // A lone unknown word is taken for a computer's name.
      if (result.error === 'invalid' && result.at < line.length && !/\s/.test(line) && !execGrammar(level).next(line)?.words.length) return has(globals(this.top.dev), 'no ip domain lookup') ? `Translating "${line}"\n\n% Bad IP address or host name\n% Unknown command or computer name, or unable to find computer address` : `Translating "${line}"...domain server (${value(globals(this.top.dev), 'ip name-server') ?? '255.255.255.255'})\n% Bad IP address or host name\n% Unknown command or computer name, or unable to find computer address`;
      return this.wrong(result.error === 'invalid' ? { error: 'invalid', at: result.at + lead } : result, line);
    }
    this.understood = result.text;
    const out = result.command!.run(this, result.values, result.text, result.words) ?? '';
    return pipe.length ? filter(out, pipe.join('|')) : out;
  }

  // ---- getting in and out
  enable(): string | void {
    const f = this.top, g = globals(f.dev), secret = value(g, 'enable secret'), word = secret ? f.dev.secrets[secret.slice(2)] : passwordOf(value(g, 'enable password'));
    if (f.level > 1) return;
    if (word === undefined) { if (f.console) { f.level = 15; return; } return '% No password set'; }
    let left = 3;
    const next = (line: string): string | void => { if (line === word) { f.level = 15; return; } if (--left) { this.ask('Password: ', next, true); return; } return '% Bad secrets'; };
    this.ask('Password: ', next, true);
  }
  leave(): string | void {
    if (this.frames.length > 1) { const { dev } = this.frames.pop()!; return this.top.kind === 'host' ? `Connection to ${this.address(dev)} closed.` : `\n[Connection to ${this.address(dev)} closed by foreign host]`; }
    const { dev } = this.top;
    this.frames = [this.frame(dev, true)];
    if (!isNetwork(dev)) return;
    this.ask('', () => { if (this.locked(dev, 'con')) this.login(dev, 'con'); });
    return `\n\n${value(globals(dev), 'hostname')} con0 is now available\n\n\nPress RETURN to get started.\n\n`;
  }
  private address(dev: Device) { const i = this.net.l3(dev).find(l => l.ip !== null && l.up); return i ? ipText(i.ip!) : dev.name; }
  private lineOf(dev: Device, which: 'con' | 'vty') { return sections(dev, `line ${which}`)[0]; }
  private locked(dev: Device, which: 'con' | 'vty') { const s = this.lineOf(dev, which); return has(globals(dev), 'aaa new-model') || has(s, 'login'); }
  private banner(dev: Device) { const text = value(globals(dev), 'banner motd'); return text ? `\n${text.replace(/\^C/g, '')}\n` : ''; }
  // The ways a login may be checked, in order: "local", "enable", "line", "none", or a server group.
  private methods(dev: Device, which: 'con' | 'vty'): string[] {
    const s = this.lineOf(dev, which), g = globals(dev);
    if (!has(g, 'aaa new-model')) return [has(s, 'login') ? value(s, 'login') === 'local' ? 'local' : 'line' : 'none'];
    const list = value(s, 'login authentication') ?? 'default', set = value(g, `aaa authentication login ${list}`);
    return (set ?? 'local').replace(/group (\S+)/g, 'group:$1').split(' ');
  }
  // Whether a name and password get in; null when no server answers and there is nothing else to ask.
  private check(dev: Device, which: 'con' | 'vty', user: string, word: string): { ok: boolean; level: number } {
    for (const method of this.methods(dev, which)) {
      if (method === 'none') return { ok: true, level: 1 };
      if (method === 'line') return { ok: word === passwordOf(value(this.lineOf(dev, which), 'password')), level: 1 };
      if (method === 'enable') { const g = globals(dev), secret = value(g, 'enable secret'); return { ok: word === (secret ? dev.secrets[secret.slice(2)] : passwordOf(value(g, 'enable password'))), level: 1 }; }
      if (method.startsWith('local')) { const text = value(globals(dev), `username ${user}`); if (!text) return { ok: false, level: 1 }; const m = /^(?:privilege (\d+) ?)?(secret|password)? ?(?:9 )?(.*)$/.exec(text)!; return { ok: (m[2] === 'secret' ? dev.secrets[m[3]] : passwordOf(m[3])) === word, level: Number(m[1] ?? 1) }; }
      const answer = this.server(dev, method.slice(6), user, word);
      if (answer !== null) return { ok: answer, level: 1 };
    }
    return { ok: false, level: 1 };
  }
  // Asks the RADIUS or TACACS+ servers of a group: yes, no, or null when none answers.
  private server(dev: Device, group: string, user: string, word: string): boolean | null {
    const named = sections(dev, 'aaa group server ').find(s => s.head.endsWith(` ${group}`)), kind = group === 'radius' || named?.head.includes(' radius ') ? 'radius' : 'tacacs';
    const list = named ? named.lines.map(line => line.text.replace('server name ', '')) : sections(dev, `${kind} server `).map(s => s.head.split(' ')[2]);
    for (const name of list) {
      const s = section(dev, `${kind} server ${name}`), ip = parseIp(value(s, 'address ipv4')?.split(' ')[0] ?? '');
      if (ip === null) continue;
      const src = this.net.source(dev, ip) ?? 0, r = this.net.exchange(dev, { src, dst: ip, proto: kind === 'radius' ? 'udp' : 'tcp', sport: 40000, dport: kind === 'radius' ? 1812 : 49, ttl: 255 });
      if (!r.ok || !r.at?.spec.users || r.at.spec.key !== value(s, 'key')) continue;
      return r.at.spec.users[user] === word;
    }
    return null;
  }
  private login(dev: Device, which: 'con' | 'vty', given?: { user: string; from: number; ssh: boolean }, enter?: () => void): string | void {
    const names = !(this.methods(dev, which).every(method => method === 'line' || method === 'none' || method === 'enable'));
    let left = 3;
    const done = (user: string, level: number) => { enter?.(); this.top.level = level > 1 ? level : 1; this.top.user = user || undefined; };
    const password = (user: string) => this.ask(given?.ssh ? `${given.user}@${this.address(dev)}'s password: ` : 'Password: ', word => {
      const { ok, level } = this.check(dev, which, user, word);
      if (ok) { done(user, level); return given?.ssh ? this.banner(dev) : undefined; }
      if (--left <= 0) { if (which === 'con') { this.login(dev, 'con'); return '% Bad passwords'; } return given?.ssh ? `${given.user}@${this.address(dev)}: Permission denied (publickey,keyboard-interactive,password).` : '% Bad passwords\n[Connection closed by foreign host]'; }
      if (names && !given?.ssh) name(); else password(user);
      return given?.ssh ? 'Permission denied, please try again.' : names ? '% Login invalid\n' : undefined;
    }, true);
    const name = () => this.ask('Username: ', user => { password(user); });
    if (this.methods(dev, which)[0] === 'none') { done(given?.user ?? '', 1); return; }
    if (given?.ssh) { password(given.user); return; }
    this.say.push(`${this.banner(dev)}\n\nUser Access Verification\n`);
    if (names) name(); else password('');
  }
  connect(user: string | null, target: string, port: 22 | 23): string | void {
    const { net } = this, here = this.top.dev, ip = resolveName(net, here, target), host = this.top.kind === 'host', win = here.spec.os === 'windows';
    if (ip === null) return host ? `ssh: Could not resolve hostname ${target}: ${win ? 'そのようなホストは不明です。' : 'Name or service not known'}` : `Translating "${target}"\n% Bad IP address or host name`;
    const state = net.connect(here, ip, port), text = ipText(ip), r = net.ping(here, ip);
    const dev = net.data.devices.find(d => net.owns(d, ip)) ?? r.at;
    if (state !== 'open' || !dev) return host ? port === 22 ? `ssh: connect to host ${text} port 22: Connection ${state === 'refused' ? 'refused' : 'timed out'}` : win ? `接続中: ${text}...ホストへ接続できませんでした。 ポート番号: 23: 接続に失敗しました` : `Trying ${text}...\ntelnet: Unable to connect to remote host: Connection ${state === 'refused' ? 'refused' : 'timed out'}` : port === 22 ? state === 'refused' ? `[Connection to ${text} aborted: error status 0]` : '% Connection timed out; remote host not responding' : `Trying ${text} ... \n% Connection ${state === 'refused' ? 'refused by remote host' : 'timed out; remote host not responding'}`;
    const from = net.source(here, ip) ?? 0, enter = () => { this.frames.push({ ...this.frame(dev, false), from }); };
    if (!isNetwork(dev)) { enter(); return port === 23 ? `Trying ${text} ... Open` : undefined; }
    const vty = this.lineOf(dev, 'vty');
    if (port === 22) {
      if (!has(globals(dev), 'aaa new-model') && value(vty, 'login') !== 'local') { this.ask(`${user}@${text}'s password: `, () => 'Permission denied, please try again.', true); return; }
      return this.login(dev, 'vty', { user: user ?? '', from, ssh: true }, enter);
    }
    const open = host ? `Trying ${text}...\nConnected to ${text}.\nEscape character is '^]'.` : `Trying ${text} ... Open`;
    if (!has(globals(dev), 'aaa new-model') && has(vty, 'login') && value(vty, 'login') !== 'local' && !has(vty, 'password')) return `${open}\n\nPassword required, but none set\n\n[Connection to ${text} closed by foreign host]`;
    this.say.push(open);
    return this.login(dev, 'vty', { user: '', from, ssh: false }, enter);
  }

  // ---- saving, files, restarting
  save(): string { const { dev } = this.top; dev.saved = structuredClone(dev.run); return 'Building configuration...\n[OK]'; }
  dir(): string { const { dev } = this.top, files = Object.entries(dev.files).filter(([name]) => !name.startsWith('nvram:')); return ['Directory of flash:/', '', ...files.map(([name, data], i) => `${String(i + 11).padStart(5)}  -rw-  ${String(size(name, data)).padStart(16)}  Jan 18 2027 08:${String(10 + i).padStart(2, '0')}:00 +00:00  ${name}`), '', `11353194496 bytes total (${9876543210 - files.reduce((sum, [name, data]) => sum + size(name, data), 0)} bytes free)`].join('\n'); }
  private remote(url: string): { scheme: string; user?: string; word?: string; host?: string; path?: string } | null { const m = /^(scp|sftp|tftp|ftp):(?:\/\/(?:([^:@/]+)(?::([^@/]+))?@)?([^/]+)?\/?(.*))?$/i.exec(url); return m && { scheme: m[1].toLowerCase(), user: m[2], word: m[3], host: m[4], path: m[5] }; }
  copyOut(what: string, to: string): string | void {
    const { dev } = this.top, text = (what === 'startup-config' ? written(dev.saved ?? []) : written(dev.run)).join('\n'), base = `${value(globals(dev), 'hostname')!.toLowerCase()}-confg`;
    if (/^flash:/.test(to)) { const name = to.replace(/^flash:\/?/, ''), put = (file: string) => { dev.files[file] = text; return `${text.length} bytes copied in 0.412 secs (${Math.round(text.length / .412)} bytes/sec)`; }; if (name) { this.ask(`Destination filename [${name}]? `, line => put(line || name)); return; } this.ask('Destination filename [running-config]? ', line => put(line || 'running-config')); return; }
    return this.transfer(to, base, (server, name) => { server.files[name] = text; return `Writing ${name} !\n${text.length} bytes copied in 1.204 secs (${Math.round(text.length / 1.204)} bytes/sec)`; });
  }
  copy(from: string, to: string): string | void {
    const { dev } = this.top, source = this.remote(from);
    if (source && /^flash:/.test(to)) return this.transfer(from, source.path ?? '', (server, name) => { const data = server.files[name]; if (data === undefined) return `%Error opening ${source.scheme}://${this.address(server)}/${name} (No such file or directory)`; dev.files[to.replace(/^flash:\/?/, '') || name.split('/').at(-1)!] = data; return `!!!!!!!!!!!!!!!!\n${size(name, data)} bytes copied in 12.318 secs (${Math.round(size(name, data) / 12.318)} bytes/sec)`; }, 'Source filename');
    if (/^flash:/.test(from)) { const name: string = from.replace(/^flash:\/?/, ''), data = dev.files[name]; if (data === undefined) return `%Error opening flash:/${name} (No such file or directory)`; if (this.remote(to)) return this.transfer(to, name, (server, file) => { server.files[file] = data; return `Writing ${file} !\n${size(name, data)} bytes copied in 8.112 secs`; }); if (/^(running-config|startup-config)$/.test(to)) { this.ask(`Destination filename [${to}]? `, () => this.restore(data, to)); return; } }
    if (source && /^(running-config|startup-config)$/.test(to)) return this.transfer(from, source.path ?? '', (server, name) => { const data = server.files[name]; return data === undefined ? `%Error opening ${source.scheme}://${this.address(server)}/${name} (No such file or directory)` : `!\n${this.restore(data, to)}`; }, 'Source filename');
    return `${' '.repeat(this.promptWas.length + 5)}^\n% Invalid input detected at '^' marker.\n`;
  }
  // A configuration from a file: laid over what runs, put in its place, or kept for the next start.
  private typed(dev: Device, net: Net, text: string) { const heard = [...dev.log]; configure(net, dev, text.split('\n').filter(line => !/^\s*(!|end$|version |Building|Current configuration)/.test(line)).join('\n')); dev.log = heard; }
  private whole(text: string): Section[] { const net = this.net.clone(), dev = net.device(this.top.dev.name)!; factory(dev); for (const port of dev.run) if (text.includes(`${port.head}\n`) && port.head.startsWith('interface ')) port.lines = port.lines.filter(line => line.key !== 'shutdown'); net.changed(); this.typed(dev, net, text); return dev.run; }
  merge(text: string): string { this.typed(this.top.dev, this.net, text); this.net.changed(); this.settle(); return `${text.length} bytes copied in 0.312 secs (${Math.round(text.length / .312)} bytes/sec)`; }
  private restore(text: string, to: string): string { if (to === 'running-config') return this.merge(text); this.top.dev.saved = this.whole(text); return `[OK]\n${text.length} bytes copied in 0.412 secs (${Math.round(text.length / .412)} bytes/sec)`; }
  swap(text: string) { this.top.dev.run = this.whole(text); this.net.changed(); this.settle(); }
  private transfer(url: string, base: string, act: (server: Device, name: string) => string, asked = 'Destination filename'): string | void {
    const r = this.remote(url), { net } = this, { dev } = this.top;
    if (!r) return `${' '.repeat(this.promptWas.length + 5)}^\n% Invalid input detected at '^' marker.\n`;
    const secure = r.scheme === 'scp' || r.scheme === 'sftp', state = { host: r.host ?? '', user: r.user ?? '', name: r.path || base };
    const go = (word: string) => {
      const ip = resolveName(net, dev, state.host), server = ip === null ? undefined : net.data.devices.find(d => net.owns(d, ip));
      if (ip === null || !server || (secure ? net.connect(dev, ip, 22) !== 'open' : !net.ping(dev, ip).ok)) return `%Error opening ${r.scheme}://${state.host}/${state.name} (Timed out)`;
      if (secure && server.spec.users && server.spec.users[state.user] !== word) return `%Error opening ${r.scheme}://${state.user}@${state.host}/${state.name} (Permission denied)`;
      return act(server, state.name);
    };
    const pass = () => { if (!secure) return go(''); if (r.word) return go(r.word); this.ask('Password: ', word => go(word), true); };
    const file = () => { this.ask(`${asked} [${state.name}]? `, line => { state.name = line || state.name; return pass(); }); };
    const who = () => { if (!secure || r.user) { file(); return; } const name = value(globals(dev), 'hostname')!; this.ask(`Destination username [${name}]? `, line => { state.user = line || name; file(); }); };
    if (r.host) { this.ask(`Address or name of remote host [${r.host}]? `, line => { state.host = line || state.host; who(); }); return; }
    this.ask('Address or name of remote host []? ', line => { state.host = line; if (!line) return '%Error: no remote host given'; who(); });
  }
  restart(six: boolean) { const { dev } = this.top; for (const id of Object.keys(dev.rid)) if (id.startsWith('v6-') === six) delete dev.rid[id]; for (const id of Object.keys(dev.dr)) if (id.startsWith('v6-') === six) delete dev.dr[id]; const { view } = this.net; for (const v of (six ? view.ospf6 : view.ospf).get(dev.name) ?? []) for (const link of v.links) for (const n of link.neighbors) this.net.note(dev, `%OSPF${six ? 'v3' : ''}-5-ADJCHG: Process ${v.pid}, Nbr ${ipText(n.rid)} on ${link.l3.name} from ${n.state} to DOWN, Neighbor Down: Interface down or detached`);
    // The others notice that it left before it comes back: whoever stands by takes its place.
    this.away(dev, six);
  }
  private away(dev: Device, six: boolean) {
    const { net } = this, gone = new Set((six ? net.view.ospf6 : net.view.ospf).get(dev.name)?.map(v => v.rid));
    for (const other of net.data.devices) for (const [id, held] of Object.entries(other.dr)) if (id.startsWith('v6-') === six && other !== dev) { if (gone.has(held.dr)) { held.dr = held.bdr; held.bdr = 0; } if (gone.has(held.bdr)) held.bdr = 0; }
    net.changed();
  }
  reload(): string {
    const { dev } = this.top, saved = dev.saved;
    factory(dev);
    if (saved) dev.run = structuredClone(saved);
    Object.assign(dev, { down: {}, macs: [], arp: [], nd: [], nat: [], natHits: 0, got: {}, snoop: [], portSecurity: {}, rid: {}, hits: {}, counters: {}, log: [], active: {} });
    this.away(dev, false); this.away(dev, true); dev.dr = {}; this.net.changed(); this.settle();
    this.heard = 0;
    while (this.frames.length > 1) this.frames.pop();
    this.frames = [this.frame(this.home, true)];
    this.ask('', () => { if (isNetwork(this.home) && this.locked(this.home, 'con')) this.login(this.home, 'con'); });
    return `\n*** ${this.net.time()}: %SYS-5-RELOAD: Reload requested by console. Reload Reason: Reload Command.\n\n（起動しています…）\n\nPress RETURN to get started.\n`;
  }

  // ---- ping and traceroute
  ping(target: string, v: Values): string | void {
    const { net } = this, { dev } = this.top, six = target.includes(':') ? parseIp6(target) : null;
    if (six !== null) return this.ping6(target, v);
    const dst = resolveName(net, dev, target);
    if (dst === null) return `Translating "${target}"...domain server (${value(globals(dev), 'ip name-server') ?? '255.255.255.255'})\n% Unrecognized host or address, or protocol not running.`;
    const count = Math.min(1000, Number(v.n ?? 5)), src = v.if ? net.l3(dev, v.if)[0]?.ip ?? null : v.from ? parseIp(v.from) : undefined;
    if (src === null || (v.from && !net.owns(dev, src!))) return '% Invalid source address- IP address not on any of our up interfaces';
    const named = parseIp(target) === null ? `Translating "${target}"...domain server (${value(globals(dev), 'ip name-server')}) [OK]\n\n` : '';
    const r = net.ping(dev, dst, src ?? undefined), marks = Array.from({ length: count }, (_, i) => r.ok ? i === 0 && r.arped ? '.' : '!' : (r.why === 'unreachable' || r.why === 'prohibited') && r.at !== dev ? i % 2 ? '.' : 'U' : '.');
    for (let i = 1; i < Math.min(count, 5); i++) net.ping(dev, dst, src ?? undefined);
    const good = marks.filter(mark => mark === '!').length;
    return `${named}Type escape sequence to abort.\nSending ${count}, ${v.size ?? 100}-byte ICMP Echos to ${ipText(dst)}, timeout is 2 seconds:\n${src !== undefined ? `Packet sent with a source address of ${ipText(src)} \n` : ''}${marks.join('').replace(/(.{70})(?=.)/g, '$1\n')}\nSuccess rate is ${Math.floor(good / count * 100)} percent (${good}/${count})${good ? `, round-trip min/avg/max = 1/1/${1 + (r.back?.hops.length ?? 1)} ms` : ''}`;
  }
  ping6(target: string, v: Values): string | void {
    const { net } = this, { dev } = this.top, dst = parseIp6(target);
    if (dst === null) return '% Unrecognized host or address, or protocol not running.';
    const run = (iface?: string): string => { const count = Number(v.n ?? 5), r = net.ping6(dev, dst, iface), marks = (r.ok ? '!' : r.why === 'unreachable' ? 'U' : '.').repeat(count); return r.why === 'source' && !r.ok ? `% No valid route for destination` : `Type escape sequence to abort.\nSending ${count}, 100-byte ICMP Echos to ${ip6Text(dst)}, timeout is 2 seconds:\n${iface ? `Packet sent with a source address of ${ip6Text(net.source6(dev, dst, iface) ?? 0n)}%${iface}\n` : ''}${marks}\nSuccess rate is ${r.ok ? 100 : 0} percent (${r.ok ? count : 0}/${count})${r.ok ? ', round-trip min/avg/max = 1/1/2 ms' : ''}`; };
    if (dst >> 118n === 0x3fan) { this.ask('Output Interface: ', line => { const name = net.l3(dev).find(i => i.name.toLowerCase() === line.toLowerCase().replace(/\s/g, ''))?.name; return name ? run(name) : '% Invalid interface. Use full interface name without spaces (e.g. GigabitEthernet0/0/0)'; }); return; }
    return run();
  }
  // Extended ping: a bare "ping" asks for everything.
  wizard(): void {
    const v: Values = {};
    const steps: [string, (line: string) => void][] = [['Target IP address: ', line => { v.word = line; }], ['Repeat count [5]: ', line => { if (line) v.n = line; }], ['Datagram size [100]: ', line => { if (line) v.size = line; }], ['Timeout in seconds [2]: ', () => {}], ['Extended commands [n]: ', line => { if (/^y/i.test(line)) steps.splice(at + 1, 0, ['Source address or interface: ', from => { const i = this.net.l3(this.top.dev).find(l => l.name.toLowerCase() === from.toLowerCase().replace(/\s/g, '')); if (i) v.if = i.name; else if (from) v.from = from; }], ['Type of service [0]: ', () => {}], ['Set DF bit in IP header? [no]: ', () => {}], ['Validate reply data? [no]: ', () => {}], ['Data pattern [0x0000ABCD]: ', () => {}], ['Loose, Strict, Record, Timestamp, Verbose[none]: ', () => {}]); }], ['Sweep range of sizes [n]: ', () => {}]];
    let at = 0;
    const step = (): void => this.ask(steps[at][0], line => { steps[at][1](line.trim()); if (at === 0 && !v.word) return '% Bad IP address'; at++; if (at < steps.length) { step(); return; } if (v.from && parseIp(v.from) === null) return '% Invalid source'; return this.ping(v.word, v); });
    this.ask('Protocol [ip]: ', () => { step(); });
  }
  traceroute(target: string, v: Values): string {
    const { net } = this, { dev } = this.top, dst = resolveName(net, dev, target);
    if (dst === null) return target.includes(':') ? this.trace6(target) : '% Unrecognized host or address.';
    const src = v.if ? net.l3(dev, v.if)[0]?.ip ?? undefined : v.from ? parseIp(v.from)! : undefined, hops = trace(net, dev, dst, src), done = hops.at(-1)?.end;
    return ['Type escape sequence to abort.', `Tracing the route to ${ipText(dst)}`, 'VRF info: (vrf in name/id, vrf out name/id)', ...hops.map((h, i) => `${String(i + 1).padStart(3)} ${h.hop === null ? ' *  *  * ' : h.mark ? `${ipText(h.hop)} ${h.mark === '!X' ? '!A' : '!H'}  *  ${h.mark === '!X' ? '!A' : '!H'} ` : h.end ? `${ipText(h.hop)} 1 msec *  1 msec` : `${ipText(h.hop)} 1 msec 1 msec 1 msec`}`), ...(done ? [] : ['（この先も同じ行が続くので、練習用の環境ではここで打ち切ります。本物では Ctrl+Shift+6 で止めます）'])].join('\n');
  }
  trace6(target: string): string {
    const { net } = this, { dev } = this.top, dst = parseIp6(target);
    if (dst === null) return '% Unrecognized host or address.';
    const rows: string[] = [];
    for (let ttl = 1; ttl <= 8; ttl++) { const r = net.walk6(dev, dst, ttl); if (r.ok) { rows.push(`  ${ttl} ${ip6Text(dst)} 1 msec 1 msec 1 msec`); break; } rows.push(r.why === 'ttl' ? `  ${ttl} ${ip6Text(r.hops.at(-1)!)} 1 msec 1 msec 1 msec` : `  ${ttl}  *  *  * `); }
    return ['Type escape sequence to abort.', `Tracing the route to ${ip6Text(dst)}`, '', ...rows].join('\n');
  }

  // ---- "?" and Tab
  private grammars(): Grammar<unknown>[] { const f = this.top; return f.mode ? [grammarOf(f.mode, f.dev), ...(f.mode === 'config' ? [] : [grammarOf('config', f.dev)])] : [execGrammar(f.level)]; }
  help(line: string): string {
    if (this.pending || this.top.kind === 'host') return '';
    const special = /^\s*(do|no)\s+/i.exec(line), rest = special ? line.slice(special[0].length) : line, list = special?.[1].toLowerCase() === 'do' ? [execGrammar(15)] : this.grammars();
    const found = list.map(g => g.next(rest)).filter(r => r !== null), usable = found.filter(r => r.words.length || r.params.length || r.end), first = usable[0];
    if (!first) return '% Unrecognized command\n';
    if (/\S$/.test(rest) && rest) return `${first.words.join('  ')}\n`;
    const more = !rest.trim() && this.top.mode ? ['do', 'end', 'exit', 'no'] : [];
    const words = [...new Set([...first.words, ...more])].sort((a, b) => a.toLowerCase() < b.toLowerCase() ? -1 : 1), wide = Math.min(24, Math.max(4, ...words.map(word => word.length), ...first.params.map(word => word.length)));
    return `${[...first.params, ...words].map(word => `  ${word.padEnd(wide)}  ${helpOf(word)}`.trimEnd()).concat(first.end ? ['  <cr>'] : []).join('\n')}\n`;
  }
  complete(line: string): string {
    if (this.pending || this.top.kind === 'host' || !/\S$/.test(line)) return line;
    const special = /^\s*(do|no)\s+/i.exec(line), rest = special ? line.slice(special[0].length) : line, list = special?.[1].toLowerCase() === 'do' ? [execGrammar(15)] : this.grammars();
    for (const g of list) { const r = g.next(rest); if (r?.words.length === 1) return `${line.replace(/\S+$/, '')}${r.words[0]} `; if (r?.words.length) return line; }
    return line;
  }
}
const size = (name: string, data: string) => /\.bin$/.test(name) ? 48218112 + data.length : data.length;
// "| include", "| section" and the others.
function filter(out: string, pipe: string): string {
  const m = /^(i(?:nclude)?|inc\w*|e(?:xclude)?|exc\w*|b(?:egin)?|s(?:ection)?|sec\w*|c(?:ount)?)\s+(.+)$/i.exec(pipe.trim());
  if (!m) return "% Invalid input detected at '^' marker.";
  let test: RegExp; try { test = new RegExp(m[2]); } catch { return '% Failed to compile regular expression'; }
  const rows = out.split('\n'), how = m[1][0].toLowerCase();
  if (how === 'i') return rows.filter(row => test.test(row)).join('\n');
  if (how === 'e') return rows.filter(row => !test.test(row)).join('\n');
  if (how === 'c') return `Number of lines which match regexp = ${rows.filter(row => test.test(row)).length}`;
  if (how === 'b') { const at = rows.findIndex(row => test.test(row)); return at < 0 ? '' : rows.slice(at).join('\n'); }
  const kept: string[] = []; let on = false;
  for (const row of rows) { if (!/^\s/.test(row)) on = test.test(row); else if (test.test(row) && !on) { kept.push(row); continue; } if (on) kept.push(row); }
  return kept.join('\n');
}
// Types configuration lines before a lab begins. A line that starts with "!exec " is a command.
export function configure(net: Net, dev: Device, text: string): string[] {
  const s = new Session(net, dev), wrong: string[] = [];
  s.pending = null; s.top.level = 15; s.top.mode = 'config';
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const command = /^!exec (.+)$/.exec(line.trim());
    if (command) { const mode: Mode | null = s.top.mode, { at } = s.top; s.top.mode = null; let out = s.input(command[1]); for (let asked = s.waiting(); asked !== null; asked = s.waiting()) out += s.input(/no\]/.test(asked) ? 'yes' : ''); s.top.mode = mode; s.top.at = at; if (/^%|\n%/.test(out)) wrong.push(`${line}: ${out.trim()}`); continue; }
    const out = s.input(line);
    if (/(^|\n)\s*(\^\n)?% ?(Invalid|Incomplete|Ambiguous|Bad|IP addr)|Command rejected/.test(out)) wrong.push(`${line}: ${out.trim()}`);
    if (s.pending) s.input('');
  }
  dev.log = []; dev.arp = []; dev.macs = []; dev.hits = {}; dev.counters = {};
  return wrong;
}
