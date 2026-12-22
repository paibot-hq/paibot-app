// Asking name servers: dig, host, nslookup, resolvectl. The answers come from the made-up world in state.ts (example.com and the
// like); what /etc/hosts says counts only through systemd-resolved, as on a real Ubuntu.
import { programs, type Ctx } from '../shell.ts';
import { formatDate } from '../zone.ts';
import { findUnit, isIp, listening, lookup, nameServer, net, OUTSIDE, reach, startUnit } from '../state.ts';
import type { Machine } from '../machine.ts';
import { only } from '../world.ts';
import { arp, cannot, dnsName, dnsOf, linkOf, revertDns, say, setDns } from './net-lib.ts';
import { DIG_USAGE, HOST_USAGE } from './net-text.ts';

export interface Record_ { name: string; ttl: number; type: string; data: string }
export interface Answer { status: 'NOERROR' | 'NXDOMAIN' | 'SERVFAIL' | 'REFUSED'; answers: Record_[]; authority: Record_[]; local?: boolean }
const TYPES = ['A', 'AAAA', 'MX', 'NS', 'TXT', 'SOA', 'CNAME', 'PTR', 'SRV', 'CAA', 'DS', 'DNSKEY', 'ANY', 'HTTPS', 'NAPTR', 'TLSA', 'AXFR'];
const ZONES: Record<string, { ns: string; mx?: string; txt?: string }> = {
  'example.com': { ns: 'ns.example.com', mx: '10 mail.example.com.', txt: '"v=spf1 mx -all"' }, 'example.net': { ns: 'ns.example.net' }, 'example.lan': { ns: 'router.example.lan' },
};
const arpa = (ip: string) => `${ip.split('.').reverse().join('.')}.in-addr.arpa`;
const soa = (zone: string) => `ns.${zone}. hostmaster.${zone}. 2026120101 7200 3600 1209600 3600`;

// What the router's name server knows.
function world(m: Machine, name: string, type: string): Answer {
  const zone = Object.keys(ZONES).find(z => name === z || name.endsWith(`.${z}`)), about = zone === name ? ZONES[zone] : undefined;
  const answers: Record_[] = [], add = (kind: string, data: string) => { if (type === kind || type === 'ANY') answers.push({ name, ttl: 3600, type: kind, data }); };
  const back = /^(\d+\.\d+\.\d+\.\d+)\.in-addr\.arpa$/.exec(name), host = back && dnsName(m, back[1].split('.').reverse().join('.'));
  const machine = name.endsWith('.example.lan') ? m.world.machines.find(other => other.hostname.split('.')[0] === name.replace('.example.lan', '')) : undefined;
  const ip = machine ? net(machine).links.find(link => link.type !== 'loopback' && link.addresses.length)?.addresses[0].ip : OUTSIDE.find(entry => entry.names.includes(name))?.ip;
  if (host) add('PTR', `${host}.`);
  if (ip) add('A', ip);
  if (about?.mx) add('MX', about.mx);
  if (about) add('NS', `${about.ns}.`);
  if (about?.txt) add('TXT', about.txt);
  if (about && type === 'SOA') add('SOA', soa(name));
  const known = Boolean(ip || host || about || Object.values(ZONES).some(z => z.ns === name));
  return { status: known ? 'NOERROR' : 'NXDOMAIN', answers, authority: answers.length || !zone ? [] : [{ name: zone, ttl: 3600, type: 'SOA', data: soa(zone) }] };
}
// systemd-resolved on 127.0.0.53: /etc/hosts and this computer's own name first, then the servers of the links.
function resolved(m: Machine, name: string, type: string): Answer {
  const lines = m.text('/etc/hosts').split('\n').map(line => line.replace(/#.*/, '').trim().split(/\s+/)).filter(([ip, ...names]) => names.length && isIp(ip));
  const own = (answers: Record_[]): Answer => ({ status: 'NOERROR', answers, authority: [], local: true });
  const record = (kind: string, data: string, from = name): Record_ => ({ name: from, ttl: 0, type: kind, data });
  if (name === 'localhost' || name.endsWith('.localhost')) return own(type === 'A' || type === 'ANY' ? [record('A', '127.0.0.1')] : type === 'AAAA' ? [record('AAAA', '::1')] : []);
  const line = lines.find(([, ...names]) => names.includes(name));
  if (line) return own([...(line[1] !== name ? [record('CNAME', `${line[1]}.`)] : []), ...(type === 'A' || type === 'ANY' ? [record('A', line[0], line[1])] : [])]);
  const back = lines.find(([ip]) => arpa(ip) === name);
  if (back) return own(type === 'PTR' || type === 'ANY' ? back.slice(1).map(host => record('PTR', `${host}.`)) : []);
  if (name === '1.0.0.127.in-addr.arpa') return own([record('PTR', 'localhost.')]);
  if (name === m.hostname) return own(type === 'A' || type === 'ANY' ? net(m).links.filter(link => link.type !== 'loopback').flatMap(link => link.addresses.map(a => record('A', a.ip))) : []);
  if (name === '') return own([]);
  if (!nameServer(m) && !net(m).dns.some(ip => ip === '192.168.1.1' && arp(m, ip) === 'ok')) return { status: 'SERVFAIL', answers: [], authority: [], local: true };
  if (!name.includes('.')) return { status: 'SERVFAIL', answers: [], authority: [], local: true };
  return world(m, name, type);
}
// Asks one server. A string is why there was no answer.
export function ask(m: Machine, server: string, name: string, type: string): Answer | 'timed out' | 'connection refused' | 'host unreachable' | 'network unreachable' {
  name = name.toLowerCase().replace(/\.$/, '');
  if (server === '127.0.0.53') { const unit = findUnit(m, 'systemd-resolved'); return unit && unit.active !== 'active' ? 'connection refused' : m.distro === 'ubuntu' ? resolved(m, name, type) : 'connection refused'; }
  const link = arp(m, server);
  if (link === 'net') return 'network unreachable';
  if (server === '192.168.1.1' && link === 'ok') return world(m, name, type);
  const found = reach(m, server, 53, 'udp');
  if (found.ok && found.machine && listening(found.machine).some(entry => entry.port === 53 && entry.proto === 'udp')) return world(m, name, type);
  return !found.ok && found.why === 'refused' ? 'connection refused' : !found.ok && found.why === 'route' && link === 'ok' ? 'host unreachable' : 'timed out';
}
const firstServer = (m: Machine) => /^nameserver\s+(\S+)/m.exec(m.text('/etc/resolv.conf'))?.[1] ?? '127.0.0.1';
const waitFor = (ctx: Ctx, why: string, seconds: number) => ctx.sh.wait(why === 'timed out' ? seconds : 0);

// dig
const tabs = (text: string, column: number) => { const at = text.length; return `${text}${at < column ? '\t'.repeat(Math.ceil((column - at) / 8)) : ' '}`; };
const wire = (data: string, type: string) => type === 'A' ? 4 : type === 'AAAA' ? 16 : type === 'SOA' ? 20 + 4 + 13 : type === 'MX' ? 2 + data.split('.')[0].length - 1 : type === 'TXT' ? data.length - 1 : data.length + 1;
const rowOf = (r: Record_) => `${tabs(`${r.name}.`, 24)}${r.ttl}\tIN\t${r.type}\t${r.data}\n`;
interface Query { name: string; type: string; given: string }
programs({
  async dig(ctx, args) {
    const { m } = ctx, flags: Record<string, boolean> = { cmd: true, comments: true, question: true, answer: true, authority: true, additional: true, stats: true, short: false };
    const queries: Query[] = [], given = args.join(' ');
    let server = '', type = '', tries = 3, time = 5, port = 53;
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg.startsWith('@')) { server = arg.slice(1); continue; }
      if (arg.startsWith('+')) {
        const [word, value] = arg.slice(1).split('='), no = word.startsWith('no'), key = no ? word.slice(2) : word;
        if (key === 'all') for (const name of ['cmd', 'comments', 'question', 'answer', 'authority', 'additional', 'stats']) flags[name] = !no;
        else if (key in flags) flags[key] = !no;
        else if (key === 'tries') tries = Number(value); else if (key === 'retry') tries = Number(value) + 1; else if (key === 'time' || key === 'timeout') time = Number(value);
        else if (['recurse', 'rec', 'tcp', 'vc', 'search', 'edns', 'cookie', 'multiline', 'ttlid', 'cl', 'dnssec', 'trace', 'nssearch', 'identify', 'yaml'].includes(key)) { if (['multiline', 'trace', 'nssearch', 'yaml', 'dnssec', 'identify'].includes(key) && !no) throw cannot(ctx, arg); }
        else throw say(`Invalid option: ${arg}\n${DIG_USAGE}`);
        continue;
      }
      if (arg === '-x') { const ip = args[++i] ?? ''; if (!isIp(ip)) throw say(`Invalid IP address ${ip}\n`); queries.push({ name: arpa(ip), type: 'PTR', given: ip }); continue; }
      if (arg === '-t') { const word = (args[++i] ?? '').toUpperCase(); if (!TYPES.includes(word)) { ctx.err(`;; Warning, ignoring invalid type ${args[i]}\n`); continue; } type = word; if (queries.length && !queries.at(-1)!.type) queries.at(-1)!.type = word; continue; }
      if (arg === '-p') { port = Number(args[++i]); continue; }
      if (arg === '-4' || arg === '-u' || arg === '-r') continue;
      if (arg === '-v') { ctx.err(`${ctx.m.distro === 'ubuntu' ? 'DiG 9.18.39-0ubuntu0.24.04.9-Ubuntu' : 'DiG 9.16.23-RH'}\n`); return 0; }
      if (arg === '-h') { ctx.out(DIG_USAGE); return 0; }
      if (arg.startsWith('-')) throw cannot(ctx, arg);
      if (TYPES.includes(arg.toUpperCase())) { if (queries.length && !queries.at(-1)!.type) queries.at(-1)!.type = arg.toUpperCase(); else type = arg.toUpperCase(); continue; }
      if (arg === 'IN' || arg === 'in') continue;
      queries.push({ name: arg.replace(/\.$/, ''), type, given: arg }); type = '';
    }
    if (!queries.length) queries.push({ name: '', type: type || 'NS', given: '' });
    let address = firstServer(m), shownServer = '';
    if (server) { const ip = lookup(m, server); if (!ip) throw say(`dig: couldn't get address for '${server}': not found\n`); address = ip; shownServer = server; }
    let status = 0, first = true;
    for (const query of queries) {
      const { name } = query, kind = query.type || 'A';
      const banner = flags.cmd && !flags.short && first ? `\n; <<>> ${m.distro === 'ubuntu' ? 'DiG 9.18.39-0ubuntu0.24.04.9-Ubuntu' : 'DiG 9.16.23-RH'} <<>>${given ? ` ${given}` : ''}\n${shownServer ? '; (1 server found)\n' : ''};; global options: +cmd\n` : '';
      first = false;
      let answer: ReturnType<typeof ask> = 'timed out';
      for (let n = 0; n < tries; n++) {
        answer = port === 53 ? ask(m, address, name, kind) : 'connection refused';
        if (typeof answer !== 'string') break;
        await waitFor(ctx, answer, time);
        ctx.out(answer === 'network unreachable' ? `;; UDP setup with ${address}#${port}(${address}) for ${query.given} failed: network unreachable.\n` : `;; communications error to ${address}#${port}: ${answer}\n`);
      }
      if (typeof answer === 'string') { ctx.out(answer === 'network unreachable' ? ';; no servers could be reached\n' : `${banner}${flags.short ? '' : ';; no servers could be reached\n'}`); status = 9; continue; }
      if (flags.short) { ctx.out(answer.answers.map(r => `${r.data}\n`).join('')); continue; }
      const { answers, authority } = answer, bit = answer.local ? `qr aa rd ra${answer.status === 'NOERROR' ? ' ad' : ''}` : 'qr rd ra';
      let out = banner;
      if (flags.comments) out += `;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${answer.status}, id: ${Math.floor(m.world.random() * 65536)}\n;; flags: ${bit}; QUERY: 1, ANSWER: ${answers.length}, AUTHORITY: ${authority.length}, ADDITIONAL: 1\n\n;; OPT PSEUDOSECTION:\n; EDNS: version: 0, flags:; udp: ${address === '127.0.0.53' ? 65494 : 1232}\n`;
      if (flags.question) out += `${flags.comments ? ';; QUESTION SECTION:\n' : ''}${tabs(`;${name}.`, 32)}IN\t${kind}\n${flags.comments ? '\n' : ''}`;
      if (flags.answer && answers.length) out += `${flags.comments ? ';; ANSWER SECTION:\n' : ''}${answers.map(rowOf).join('')}${flags.comments ? '\n' : ''}`;
      if (flags.authority && authority.length) out += `${flags.comments ? ';; AUTHORITY SECTION:\n' : ''}${authority.map(rowOf).join('')}${flags.comments ? '\n' : ''}`;
      const size = 12 + name.length + 2 + 4 + 11 + answers.reduce((n, r) => n + 12 + wire(r.data, r.type), 0) + authority.reduce((n, r) => n + 12 + wire(r.data, r.type), 0);
      if (flags.stats) out += `;; Query time: ${answer.local ? 0 : Math.floor(1 + m.world.random() * 9)} msec\n;; SERVER: ${address}#${port}(${address}) (UDP)\n;; WHEN: ${formatDate(m, ctx.sh, m.now(), '%a %b %d %H:%M:%S %Z %Y')}\n;; MSG SIZE  rcvd: ${size}\n\n`;
      ctx.out(out);
    }
    return status;
  },

  async host(ctx, args) {
    const { m } = ctx, rest: string[] = [];
    let type = '', all = false;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-t') { type = (args[++i] ?? '').toUpperCase(); if (!TYPES.includes(type)) throw say(`host: invalid type: ${args[i]}\n\n`, 2); }
      else if (args[i] === '-a') { all = true; type = 'ANY'; } else if (args[i] === '-4') continue; else if (args[i] === '-W' || args[i] === '-R') i++;
      else if (args[i] === '-V') { ctx.err('host 9.18.39-0ubuntu0.24.04.9-Ubuntu\n'); return 0; }
      else if (args[i].startsWith('-')) throw cannot(ctx, args[i]); else rest.push(args[i]);
    }
    if (!rest.length) throw say(HOST_USAGE);
    const [target, server] = rest; let name = isIp(target) ? arpa(target) : target.replace(/\.$/, '');
    let address = firstServer(m);
    if (server) { const ip = lookup(m, server); if (!ip) throw say(`host: couldn't get address for '${server}': not found\n`); address = ip; }
    const wants = type ? [type] : isIp(target) ? ['PTR'] : ['A', 'AAAA', 'MX'];
    let shown = false;
    for (const kind of wants) {
      let answer = ask(m, address, name, kind);
      if (typeof answer !== 'string' && answer.status !== 'NOERROR' && !name.includes('.')) for (const domain of net(m).search) { const more = ask(m, address, `${name}.${domain}`, kind); if (typeof more !== 'string' && more.answers.length) answer = more; }
      if (typeof answer === 'string') { for (let n = 0; n < 2; n++) { await waitFor(ctx, answer, 5); ctx.out(`;; communications error to ${address}#53: ${answer}\n`); } ctx.out(';; no servers could be reached\n'); return 1; }
      if (server && !shown) { ctx.out(`Using domain server:\nName: ${server}\nAddress: ${address}#53\nAliases: \n\n`); shown = true; }
      if (answer.status !== 'NOERROR') { ctx.out(`Host ${name}${isIp(target) ? '.' : ''} not found: ${answer.status === 'NXDOMAIN' ? '3(NXDOMAIN)' : answer.status === 'SERVFAIL' ? '2(SERVFAIL)' : '5(REFUSED)'}\n`); return 1; }
      if (all) {
        ctx.out(`Trying "${name}"\n;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: ${Math.floor(m.world.random() * 65536)}\n;; flags: qr rd ra; QUERY: 1, ANSWER: ${answer.answers.length}, AUTHORITY: 0, ADDITIONAL: 0\n\n;; QUESTION SECTION:\n${tabs(`;${name}.`, 32)}IN\tANY\n\n;; ANSWER SECTION:\n${answer.answers.map(rowOf).join('')}\nReceived ${12 + name.length + 6 + answer.answers.reduce((n, r) => n + 12 + wire(r.data, r.type), 0)} bytes from ${address}#53 in 0 ms\n`);
        continue;
      }
      for (const r of answer.answers) ctx.out(`${r.name} ${({ A: 'has address', AAAA: 'has IPv6 address', MX: 'mail is handled by', NS: 'name server', PTR: 'domain name pointer', TXT: 'descriptive text', SOA: 'has SOA record', CNAME: 'is an alias for' } as Record<string, string>)[r.type] ?? `has ${r.type} record`} ${r.data}\n`);
      const alias = answer.answers.find(r => r.type === 'CNAME');
      if (alias) name = alias.data.slice(0, -1);
      if (type && !answer.answers.length) ctx.out(`${name} has no ${type} record\n`);
    }
    return 0;
  },

  async nslookup(ctx, args) {
    const { m } = ctx;
    let type = '';
    const rest = args.filter(arg => { const found = /^-(?:type|query|q|ty|querytype)=(\w+)$/i.exec(arg); if (found) type = found[1].toUpperCase(); else if (arg.startsWith('-')) throw cannot(ctx, arg); return !found; });
    const one = async (target: string, server?: string): Promise<number> => {
      const name = isIp(target) ? arpa(target) : target.replace(/\.$/, '');
      let address = firstServer(m);
      if (server) { const ip = lookup(m, server); if (!ip) { ctx.out(`nslookup: couldn't get address for '${server}': not found\n`); return 1; } address = ip; }
      const wants = type ? [type] : isIp(target) ? ['PTR'] : ['A', 'AAAA'];
      const got: Answer[] = [];
      for (const kind of wants) {
        const answer = ask(m, address, name, kind);
        if (typeof answer === 'string') { for (let n = 0; n < 3; n++) { await waitFor(ctx, answer, 5); ctx.out(`;; communications error to ${address}#53: ${answer}\n`); } ctx.out(';; no servers could be reached\n\n'); return 1; }
        got.push(answer);
      }
      if (!isIp(target)) ctx.out(`Server:\t\t${address}\nAddress:\t${address}#53\n\n`);
      if (got[0].status !== 'NOERROR') { ctx.out(`** server can't find ${name}: ${got[0].status}\n\n`); return 1; }
      const answers = got.flatMap((answer, i) => i && answer.answers.every(r => r.type === 'CNAME') ? [] : answer.answers), local = got[0].local;
      if (!answers.length) { ctx.out(`${local ? '' : 'Non-authoritative answer:\n'}*** Can't find ${name}: No answer\n\n${type && type !== 'A' ? `Authoritative answers can be found from:\n${got[0].authority.map(r => { const [origin, mail, ...numbers] = r.data.split(' '); return `${r.name}\n\torigin = ${origin.slice(0, -1)}\n\tmail addr = ${mail.slice(0, -1)}\n${['serial', 'refresh', 'retry', 'expire', 'minimum'].map((key, i) => `\t${key} = ${numbers[i]}\n`).join('')}`; }).join('')}` : ''}`); return 0; }
      if (!isIp(target) && !local) ctx.out('Non-authoritative answer:\n');
      for (const r of answers) ctx.out(r.type === 'A' || r.type === 'AAAA' ? `Name:\t${r.name}\nAddress: ${r.data}\n` : r.type === 'PTR' ? `${r.name}\tname = ${r.data}\n` : r.type === 'CNAME' ? `${r.name}\tcanonical name = ${r.data}\n` : `${r.name}\t${({ MX: 'mail exchanger', NS: 'nameserver', TXT: 'text' } as Record<string, string>)[r.type] ?? r.type.toLowerCase()} = ${r.data}\n`);
      ctx.out((type && !['A', 'AAAA', 'PTR'].includes(type)) || (isIp(target) && !local) ? '\nAuthoritative answers can be found from:\n\n' : '\n');
      return 0;
    };
    if (rest.length) return one(rest[0], rest[1]);
    // Without a name it asks for one after another.
    let server: string | undefined;
    for (;;) {
      if (ctx.in.tty) ctx.out('> ');
      const line = await ctx.in.readLine();
      if (line === null) return 0;
      const [word, value] = line.trim().split(/\s+/);
      if (word === 'exit') return 0;
      if (!word) continue;
      if (word === 'server') { if (value && lookup(m, value)) { server = value; ctx.out(`Default server: ${value}\nAddress: ${lookup(m, value)}#53\n`); } continue; }
      if (word === 'set') { const found = /^(?:type|q|querytype)=(\w+)$/i.exec(value ?? ''); if (found) type = found[1].toUpperCase(); continue; }
      await one(word, value ?? server);
    }
  },

  resolvectl(ctx, args) {
    const { m } = ctx, unit = findUnit(m, 'systemd-resolved');
    // Asking for it over D-Bus starts it.
    if (unit && unit.active !== 'active') startUnit(m, unit.name);
    const verb = args[0] ?? 'status', links = net(m).links.filter(link => link.type !== 'loopback'), index = (name: string) => net(m).links.findIndex(link => link.name === name) + 1;
    const block = (name: string) => {
      const { servers, search } = dnsOf(m, name), on = servers.length > 0;
      const rows: [string, string][] = [['Current Scopes', on ? 'DNS' : 'none'], ['Protocols', `${on ? '+' : '-'}DefaultRoute -LLMNR -mDNS -DNSOverTLS DNSSEC=no/unsupported`]];
      if (on) { rows.push(['Current DNS Server', servers[0]]); rows.push(['DNS Servers', servers.join(' ')]); }
      if (search.length) rows.push(['DNS Domain', search.join(' ')]);
      return `Link ${index(name)} (${name})\n${rows.map(([key, value]) => `${key.padStart(18)}: ${value}\n`).join('')}`;
    };
    if (verb === 'status') {
      if (args[1]) { if (!linkOf(m, args[1])) { ctx.err(`Failed to resolve interface "${args[1]}", ignoring: No such device\n`); return 0; } ctx.out(block(args[1])); return 0; }
      const mode = m.fs.has('/etc/resolv.conf', undefined, '/', false)?.type === 'l' ? 'stub' : 'foreign';
      ctx.out(`Global\n         Protocols: -LLMNR -mDNS -DNSOverTLS DNSSEC=no/unsupported\n  resolv.conf mode: ${mode}\n${links.map(link => `\n${block(link.name)}`).join('')}`);
      return 0;
    }
    if ((verb === 'dns' || verb === 'domain') && args.length > 2) {
      const [, name, ...values] = args, given = values.filter(Boolean), { servers, search } = dnsOf(m, name) ?? {};
      if (!linkOf(m, name)) throw say(`Failed to resolve interface "${name}": No such device\n`);
      if (verb === 'dns') { const bad = given.find(ip => !isIp(ip) && !/^[\da-f:]*:[\da-f:.]*$/i.test(ip)); if (bad !== undefined) throw say(`Failed to parse DNS server address: ${bad}\nFailed to set DNS configuration: Invalid argument\n`); }
      if (ctx.sh.cred.uid !== 0) throw say(`Failed to set ${verb === 'dns' ? 'DNS' : 'domain'} configuration: Interactive authentication required.\n`);
      if (verb === 'dns') setDns(m, name, given, search, true); else setDns(m, name, servers, given, true);
      return 0;
    }
    if (verb === 'revert') {
      if (!args[1]) throw say('Too few arguments.\n');
      if (!linkOf(m, args[1])) throw say(`Failed to resolve interface "${args[1]}": No such device\n`);
      if (ctx.sh.cred.uid !== 0) throw say('Failed to revert interface configuration: Interactive authentication required.\n');
      revertDns(m, args[1]);
      return 0;
    }
    if (args[1] && (verb === 'dns' || verb === 'domain')) {
      if (!linkOf(m, args[1])) throw say(`Failed to resolve interface "${args[1]}": No such device\n`);
      const { servers, search } = dnsOf(m, args[1]), list = verb === 'dns' ? servers : search;
      ctx.out(`Link ${index(args[1])} (${args[1]}):${list.length ? ` ${list.join(' ')}` : ''}\n`);
      return 0;
    }
    if (verb === 'dns' || verb === 'domain') { ctx.out(`Global:\n${links.map(link => { const { servers, search } = dnsOf(m, link.name), list = verb === 'dns' ? servers : search; return `Link ${index(link.name)} (${link.name}):${list.length ? ` ${list.join(' ')}` : ''}\n`; }).join('')}`); return 0; }
    if (verb === 'flush-caches' || verb === 'reset-statistics') return 0;
    if (['statistics', 'log-level', 'service', 'default-route', 'llmnr', 'mdns', 'dnsovertls', 'dnssec', 'nta', 'monitor', 'show-cache', 'show-server-state', 'openpgp', 'tlsa', 'reset-server-features'].includes(verb)) throw cannot(ctx, verb);
    if (verb !== 'query') throw say(`Unknown command verb '${verb}'.\n`);
    let status = 0;
    if (!args[1]) throw say('Too few arguments.\n');
    for (const name of args.slice(1)) {
      if (name.startsWith('-')) throw cannot(ctx, name);
      const back = isIp(name), answer = ask(m, '127.0.0.53', back ? arpa(name) : name, back ? 'PTR' : 'A');
      if (typeof answer === 'string') { ctx.err(`${name}: resolve call failed: ${answer}\n`); status = 1; continue; }
      if (!answer.answers.length) {
        ctx.err(answer.status === 'NXDOMAIN' ? back ? `${name}: resolve call failed: '${arpa(name)}' not found\n` : `${name}: Name '${name}' not found\n` : answer.status === 'SERVFAIL' ? `${name}: resolve call failed: No appropriate name servers or networks for name found\n` : `${name}: resolve call failed: Name '${name}' does not have any RR of the requested type\n`);
        status = 1; continue;
      }
      const dev = links.find(link => dnsOf(m, link.name).servers.length)?.name ?? '', rows = answer.answers.filter(r => r.type !== 'CNAME').map(r => r.data.replace(/\.$/, ''));
      const alias = answer.answers.find(r => r.type === 'CNAME')?.data.slice(0, -1);
      ctx.out(rows.map((data, i) => { const start = `${i ? ' '.repeat(name.length + 2) : `${name}: `}${data}`; return `${answer.local && name !== 'localhost' ? start : `${start.padEnd(ctx.sh.host.columns - 34)} -- link: ${name === 'localhost' ? 'lo' : dev}`}\n`; }).join('') + (alias ? `${' '.repeat(name.length + 2)}(${alias})\n` : ''));
      ctx.out(`\n-- Information acquired via protocol DNS in ${(1 + m.world.random() * 5).toFixed(1)}ms.\n-- Data is authenticated: ${answer.local ? 'yes' : 'no'}; Data was acquired via local or encrypted transport: ${answer.local ? 'yes' : 'no'}\n-- Data from: ${answer.local ? 'synthetic' : 'network'}\n`);
    }
    return status;
  },
});
only('ubuntu', 'resolvectl');
