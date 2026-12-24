// Who is who, and who is here: id, groups, whoami, getent, who, w, last, lastlog.
import { formatDate } from '../zone.ts';
import type { Machine } from '../machine.ts';
import { programs, type Ctx, type Shell } from '../shell.ts';
import { load, uptimeSeconds } from '../hardware.ts';
import { logins, lookup, SERVICE_PORTS, type Login } from '../state.ts';
import { absent, getopt } from './getopt.ts';
import { HELP } from './users-help.ts';
import { callerId, GROUP, groupCred, GSHADOW, PASSWD, rows, SHADOW } from './users-db.ts';

const tryHelp = (ctx: Ctx, message: string, status = 1) => { ctx.err(`${ctx.name}: ${message}\nTry '${ctx.name} --help' for more information.\n`); return status; };

function id(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx;
  const { list, rest, error } = getopt(args, 'agGnruzZ', { context: 'Z', group: 'g', groups: 'G', name: 'n', real: 'r', user: 'u', zero: 'z', help: 'h', version: 'V' });
  if (error) return tryHelp(ctx, error);
  const has = (key: string) => list.some(([k]) => k === key);
  if (has('h')) { ctx.out(HELP.id); return 0; }
  if (has('Z') && m.distro === 'ubuntu') { ctx.err('id: --context (-Z) works only on an SELinux-enabled kernel\n'); return 1; }
  const what = [...'ugGZ'].filter(has);
  if (what.length > 1) return ctx.fail('cannot print "only" of more than one choice', 1);
  if (!what.length && (has('r') || has('n'))) return ctx.fail('cannot print only names or real IDs in default format', 1);
  if (!what.length && has('z')) return ctx.fail('option --zero not permitted in default format', 1);
  let status = 0;
  const context = 'unconfined_u:unconfined_r:unconfined_t:s0-s0:c0.c1023', end = has('z') ? '\0' : '\n';
  for (const name of rest.length ? rest : [null]) {
    const user = name === null ? null : m.user(name) ?? (/^\+?\d+$/.test(name) ? m.user(Number(name)) : undefined);
    if (user === undefined) { ctx.err(`id: ‘${name}’: no such user\n`); status = 1; continue; }
    const uid = user ? user.uid : callerId(ctx), gid = user ? user.gid : sh.cred.gid, groups = user ? [...m.cred(user).groups] : groupCred(sh.cred);
    const u = (n: number) => { const known = m.user(n)?.name; return known === undefined ? String(n) : `${n}(${known})`; }, g = (n: number) => { const known = m.group(n)?.name; return known === undefined ? String(n) : `${n}(${known})`; };
    const word = (n: number, of: { name: string } | undefined) => { if (!has('n')) return String(n); if (!of) { ctx.err(m.fs.has('/etc/alpine-release') ? `id: unknown ID ${n}\n` : `id: cannot find name for ${what[0] === 'u' ? 'user' : 'group'} ID ${n}\n`); status = 1; } return of?.name ?? String(n); };
    const shown = user || has('r') ? uid : sh.cred.uid;
    if (has('u')) ctx.out(word(shown, m.user(shown)) + end);
    else if (has('g')) ctx.out(word(gid, m.group(gid)) + end);
    else if (has('G')) ctx.out(groups.map(n => word(n, m.group(n))).join(has('z') ? '\0' : ' ') + end);
    else if (has('Z')) ctx.out(context + end);
    else ctx.out(`uid=${u(uid)} gid=${g(gid)}${!user && sh.cred.uid !== uid ? ` euid=${u(sh.cred.uid)}` : ''} groups=${groups.map(g).join(',')}${m.distro === 'rhel' && !user ? ` context=${context}` : ''}\n`);
  }
  return status;
}
function groups(ctx: Ctx, args: string[]): number {
  const { m } = ctx, names = (list: readonly number[]) => list.map(gid => m.groupName(gid)).join(' ');
  if (!args.length) { ctx.out(`${names(groupCred(ctx.sh.cred))}\n`); return 0; }
  let status = 0;
  for (const name of args) {
    const user = m.user(name);
    if (user) ctx.out(`${name} : ${names(m.cred(user).groups)}\n`); else { ctx.err(`groups: ‘${name}’: no such user\n`); status = 1; }
  }
  return status;
}

// The open sessions: the shells that lead one, with where they came from when a login is on record.
export interface Session { user: string; tty: string; from: string; at: number; pid: number; uid: number }
export function sessions(m: Machine): Session[] {
  const known = logins(m);
  return [...m.procs.values()].filter(p => /^(pts|tty)/.test(p.tty) && p.stat.includes('s') && /^-?(ba|da|z|)sh$/.test(p.comm)).sort((a, b) => a.start - b.start).map(p => {
    const login = known.find(entry => entry.pid === p.pid && entry.end === undefined);
    return { user: m.userName(p.uid), uid: p.uid, tty: p.tty, from: login?.from ?? (m.distro === 'ubuntu' ? ':0' : ''), at: login?.at ?? p.start, pid: p.pid };
  });
}
export function upFor(m: Machine): string {
  const minutes = Math.floor(uptimeSeconds(m) / 60), days = Math.floor(minutes / 1440), hours = Math.floor(minutes / 60) % 24;
  return `${days ? `${days} day${days > 1 ? 's' : ''}, ` : ''}${hours ? `${String(hours).padStart(2)}:${String(minutes % 60).padStart(2, '0')}` : `${minutes % 60} min`}`;
}
export function uptimeLine(m: Machine, sh: Shell): string {
  const n = sessions(m).length;
  return ` ${formatDate(m, sh, m.now(), '%H:%M:%S')} up ${upFor(m)}, ${` ${n}`.padStart(2)} user${n > 1 ? 's' : ''},  load average: ${load(m).map(x => x.toFixed(2)).join(', ')}`;
}
const WHO = { all: 'a', boot: 'b', dead: 'd', heading: 'H', login: 'l', lookup: 'k', message: 'T', mesg: 'T', process: 'p', count: 'q', runlevel: 'r', short: 's', time: 't', users: 'u', writable: 'T', help: 'h' };
function who(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx;
  const { list, rest, error } = getopt(args, 'abdHlmpqrstuTw', WHO);
  if (error) return tryHelp(ctx, error);
  const has = (key: string) => list.some(([k]) => k === key);
  if (has('h')) { ctx.out('Usage: who [OPTION]... [ FILE | ARG1 ARG2 ]\nPrint information about users who are currently logged in.\n\n  -a  すべて    -b  起動した時刻    -H  見出しを付ける    -m  自分の端末だけ\n  -q  名前と人数だけ    -r  ランレベル    -u  操作していない時間とPIDも\n'); return 0; }
  if (rest.length > 2) return tryHelp(ctx, `extra operand ‘${rest[2]}’`);
  const when = (at: number) => formatDate(m, sh, at, '%Y-%m-%d %H:%M'), all = has('a'), wide = all || has('T') || has('w'), idle = all || has('u');
  let open = sessions(m);
  if (has('q')) { ctx.out(`${open.map(s => s.user).join(' ')}\n# users=${open.length}\n`); return 0; }
  if (has('m') || rest.length === 2) open = open.filter(s => s.tty === sh.tty);
  const line = (name: string, mark: string, tty: string, time: string, extra = '') => ctx.out(`${name.padEnd(8)}${wide ? ` ${mark}` : ''} ${tty.padEnd(12)} ${time}${extra}`.trimEnd() + '\n');
  if (has('H')) ctx.out(`NAME    ${wide ? ' M'.slice(1) + ' ' : ''} LINE         TIME            ${idle ? ' IDLE          PID' : ''} COMMENT${all ? '  EXIT' : ''}\n`);
  const only_ = (has('b') || has('r')) && !all;
  if (has('b') || all) line('', ' ', 'system boot', when(m.bootedAt));
  if (has('r') || all) line('', ' ', `run-level ${m.distro === 'ubuntu' ? 5 : 3}`, when(m.bootedAt + 4000));
  if (!only_ || idle) for (const s of open) line(s.user, '+', s.tty, when(s.at), `${idle ? `   .     ${String(s.pid).padStart(10)}` : ''}${s.from ? ` (${s.from})` : ''}`);
  return 0;
}
function w(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx;
  const { list, rest, error } = getopt(args, 'hsfuioV', { 'no-header': 'h', short: 's', from: 'f', 'no-current': 'u', 'ip-addr': 'i', 'old-style': 'o', help: '?', pids: 'p' });
  if (error) { ctx.err(`w: ${error}\n`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), short = has('s'), from = !has('f');
  if (!has('h')) ctx.out(`${uptimeLine(m, sh)}\nUSER     TTY      ${from ? 'FROM             ' : ''}${short ? '  IDLE WHAT' : 'LOGIN@   IDLE   JCPU   PCPU  WHAT'}\n`);
  for (const s of sessions(m)) {
    if (rest.length && s.user !== rest[0]) continue;
    const old = m.now() - s.at, login = old > 86400_000 * 7 ? formatDate(m, sh, s.at, '%d%b%y') : old > 43200_000 ? formatDate(m, sh, s.at, '%a%H') + '  ' : formatDate(m, sh, s.at, '%H:%M') + '  ';
    // The terminal's foreground program is the newest one on it.
    const front = [...m.procs.values()].filter(p => p.tty === s.tty && p.stat.includes('+')).sort((a, b) => b.start - a.start || b.pid - a.pid)[0] ?? m.procs.get(s.pid)!;
    const quiet = s.tty === sh.tty ? 0 : Math.min(old, 3600_000) / 1000, idle = quiet < 60 ? `${quiet.toFixed(2)}s`.padStart(7) : `${Math.floor(quiet / 60)}:${String(Math.floor(quiet % 60)).padStart(2, '0')} `.padStart(7);
    ctx.out(`${s.user.slice(0, 8).padEnd(8)} ${s.tty.padEnd(8)} ${from ? `${(s.from || '-').slice(0, 16).padEnd(16)} ` : ''}${short ? idle : `${login.padEnd(7)}${idle}  0.03s  0.01s`} ${short ? '' : ' '.repeat(0)}${front.args}`.slice(0, Math.max(40, sh.host.columns)) + '\n');
  }
  return 0;
}
const simple = (ctx: Ctx, args: string[], text: string) => { if (args[0] && args[0] !== '--help') return tryHelp(ctx, args[0].startsWith('-') ? getopt(args, '').error ?? '' : `extra operand ‘${args[0]}’`); if (args[0]) { ctx.out(`Usage: ${ctx.name} [OPTION]\n`); return 0; } ctx.out(`${text}\n`); return 0; };

// last, lastb: the logins on record, newest first.
function last(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, bad = ctx.name === 'lastb';
  const count = args.find(arg => /^-\d+$/.test(arg));
  const { list, rest, error } = getopt(args.filter(arg => arg !== count), 'adFf:in:p:Rs:t:wx', { hostlast: 'a', dns: 'd', file: 'f', fulltimes: 'F', ip: 'i', limit: 'n', nohostname: 'R', since: 's', until: 't', present: 'p', fullnames: 'w', system: 'x', help: 'h' });
  if (error) { ctx.err(`${ctx.name}: ${error}\nTry '${ctx.name} --help' for more information.\n`); return 1; }
  for (const [key] of list) if ('stp'.includes(key)) return absent(ctx, key);
  if (list.some(([k]) => k === 'h')) { ctx.out(`\nUsage:\n ${ctx.name} [options] [<username>...] [<tty>...]\n\nShow a listing of last logged in users.\n\n -<数>, -n <数>  その行数だけ    -F  日時を全部    -a  接続元を最後の列に\n -x  電源の記録も    -i  接続元をIPアドレスで\n`); return 0; }
  const has = (key: string) => list.some(([k]) => k === key), file = `/var/log/${bad ? 'btmp' : 'wtmp'}`;
  const node = m.fs.has(file), begin = logins(m)[0]?.at ?? m.bootedAt;
  if (!node || !m.fs.can(node, 4, sh.cred)) { ctx.err(`${ctx.name}: cannot open ${file}: ${node ? 'Permission denied' : 'No such file or directory'}\n`); return 1; }
  const open: Login[] = bad ? [] : sessions(m).map(s => ({ kind: 'user' as const, user: s.user, tty: s.tty, from: s.from, at: s.at }));
  const seen = logins(m).filter(entry => bad ? entry.kind === 'failed' : entry.kind !== 'failed' && (entry.kind === 'boot' || entry.end !== undefined));
  let entries = [...seen, ...open].sort((a, b) => b.at - a.at).filter(entry => !rest.length || rest.some(name => name === entry.user || name === entry.tty || (/^\d+$/.test(name) && entry.tty === `tty${name}`)));
  const limit = Number(count?.slice(1) ?? list.findLast(([k]) => k === 'n')?.[1] ?? Infinity);
  if (Number.isNaN(limit)) return ctx.fail(`failed to parse number: '${list.findLast(([k]) => k === 'n')?.[1]}'`, 1);
  entries = entries.slice(0, limit || Infinity);
  const full = has('F'), cut = (text: string, n: number) => has('w') ? text.padEnd(n) : text.slice(0, n).padEnd(n);
  for (const entry of entries) {
    const format = full ? '%a %b %e %H:%M:%S %Y' : '%a %b %e %H:%M';
    let tail: string;
    if (entry.end === undefined) tail = entry.kind === 'boot' ? '  still running' : '  still logged in';
    else {
      const minutes = Math.floor((entry.end - entry.at) / 60_000), hm = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
      const stop = entry.how === 'down' && entry.kind === 'user' ? 'down ' : formatDate(m, sh, entry.end, full ? format : '%H:%M');
      tail = `${entry.how === 'crash' ? '- crash' : `- ${stop}`} ${minutes >= 1440 ? `(${Math.floor(minutes / 1440)}+${hm})` : ` (${hm})`}`;
    }
    const time = formatDate(m, sh, entry.at, format);
    ctx.out(`${cut(entry.user, 8)} ${cut(entry.tty, 12)} ${has('a') || has('R') ? '' : `${cut(entry.from, 16)} `}${time} ${tail.replace(/^  /, '  ')}${has('a') ? `${''.padEnd(Math.max(1, 20 - tail.length))}${entry.from}` : ''}`.trimEnd() + '\n');
  }
  ctx.out(`\n${bad ? 'btmp' : 'wtmp'} begins ${formatDate(m, sh, bad ? seen[0]?.at ?? begin : begin, '%a %b %e %H:%M:%S %Y')}\n`);
  return 0;
}
function lastlog(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx;
  const { list, error } = getopt(args, 'b:hu:t:CS', { before: 'b', help: 'h', user: 'u', time: 't', clear: 'C', set: 'S' });
  if (error) { ctx.err(`lastlog: ${error}\nUsage: lastlog [options]\n`); return 2; }
  for (const [key] of list) if ('bCS'.includes(key)) return absent(ctx, key);
  const get = (key: string) => list.find(([k]) => k === key)?.[1], only_ = get('u'), days = get('t');
  if (get('h') !== undefined) { ctx.out('Usage: lastlog [options]\n\n  -t 日数  その日数のうちにログインした人だけ\n  -u 名前  その人だけ\n'); return 0; }
  if (only_ !== undefined && !m.user(only_)) { ctx.err(`lastlog: Unknown user or range: ${only_}\n`); return 1; }
  const wide = m.distro === 'ubuntu' ? 42 : 16;
  ctx.out(`Username         Port     ${'From'.padEnd(wide)} Latest\n`);
  for (const user of m.users()) {
    if (only_ !== undefined && user.name !== only_) continue;
    const at = [...logins(m).filter(entry => entry.kind === 'user' && entry.user === user.name), ...sessions(m).filter(s => s.user === user.name)].sort((a, b) => b.at - a.at)[0];
    if (days !== undefined && (!at || m.now() - at.at > Number(days) * 86400_000)) continue;
    ctx.out(at ? `${user.name.padEnd(16)} ${at.tty.padEnd(8)} ${at.from.padEnd(wide)}${wide > 20 ? '' : ' '}${formatDate(m, sh, at.at, '%a %b %e %H:%M:%S %z %Y')}\n` : `${user.name.padEnd(16)} ${''.padEnd(8)} ${''.padEnd(wide)}${wide > 20 ? '' : ' '}**Never logged in**\n`);
  }
  return 0;
}

// getent: looks a key up where the system would.
const PROTOCOLS: [string, number, string][] = [['ip', 0, 'IP'], ['icmp', 1, 'ICMP'], ['tcp', 6, 'TCP'], ['udp', 17, 'UDP'], ['ipv6', 41, 'IPv6'], ['ospf', 89, 'OSPFIGP']];
function getent(ctx: Ctx, args: string[]): number {
  const { m } = ctx, help = "Try `getent --help' or `getent --usage' for more information.\n";
  args = args.filter(arg => arg !== '-i' && arg !== '--no-idna');
  if (!args.length) { ctx.err(`getent: wrong number of arguments\n${help}`); return 1; }
  const [db, ...keys] = args;
  const files: Record<string, string> = { passwd: PASSWD, group: GROUP, shadow: SHADOW, gshadow: GSHADOW };
  let status = 0;
  const show = (found: string | null | undefined) => { if (found) ctx.out(found); else status = 2; };
  if (files[db]) {
    const node = m.fs.has(files[db]);
    if (!node || !m.fs.can(node, 4, ctx.sh.cred)) return keys.length ? 2 : 0;
    const list = rows(m, files[db]), line = (fields: string[]) => `${fields.join(':')}\n`;
    if (!keys.length) { ctx.out(list.map(line).join('')); return 0; }
    for (const key of keys) { const found = list.find(fields => fields[0] === key || ((db === 'passwd' || db === 'group') && fields[2] === key)); show(found && line(found)); }
    return status;
  }
  if (db === 'services') {
    const text = m.text('/etc/services') || Object.entries(SERVICE_PORTS).flatMap(([name, ports]) => ports.map(port => `${name} ${port}`)).join('\n');
    const list = text.split('\n').map(line => line.replace(/#.*/, '').trim().split(/\s+/)).filter(fields => fields.length > 1), line = ([name, port, ...aliases]: string[]) => `${name.padEnd(21)} ${port}${aliases.map(alias => ` ${alias}`).join('')}\n`;
    if (!keys.length) { ctx.out(list.map(line).join('')); return 0; }
    for (const key of keys) { const [name, proto] = key.split('/'), found = list.find(([entry, port, ...aliases]) => (/^\d+$/.test(name) ? port.split('/')[0] === name : entry === name || aliases.includes(name)) && (!proto || port.endsWith(`/${proto}`))); show(found && line(found)); }
    return status;
  }
  if (db === 'protocols') {
    const line = ([name, n, alias]: [string, number, string]) => `${name.padEnd(21)} ${n} ${alias}\n`;
    if (!keys.length) { ctx.out(PROTOCOLS.map(line).join('')); return 0; }
    for (const key of keys) { const found = PROTOCOLS.find(([name, n]) => name === key || String(n) === key); show(found && line(found)); }
    return status;
  }
  if (db === 'hosts' || db === 'ahosts' || db === 'ahostsv4') {
    const entries = m.text('/etc/hosts').split('\n').map(line => line.replace(/#.*/, '').trim().split(/\s+/)).filter(fields => fields.length > 1 && fields[0].includes('.'));
    if (!keys.length) { if (db !== 'hosts') return 2; ctx.out(entries.map(([ip, ...names]) => `${ip.padEnd(15)} ${names.join(' ')}\n`).join('')); return 0; }
    for (const key of keys) {
      const entry = entries.find(([ip, ...names]) => ip === key || names.includes(key)), ip = entry?.[0] ?? (/^\d+(\.\d+){3}$/.test(key) ? null : lookup(m, key));
      show(ip && (db === 'hosts' ? `${ip.padEnd(15)} ${entry ? entry.slice(1).join(' ') : key}\n` : `${ip.padEnd(15)} STREAM ${key}\n${ip.padEnd(15)} DGRAM  \n${ip.padEnd(15)} RAW    \n`));
    }
    return status;
  }
  if (['networks', 'netgroup', 'ethers', 'aliases', 'rpc', 'initgroups'].includes(db)) return absent(ctx, db);
  ctx.err(`Unknown database: ${db}\n${help}`);
  return 1;
}

programs({
  id, groups, who, w, last, lastb: last, lastlog, getent,
  whoami(ctx, args) {
    const { uid } = ctx.sh.cred, name = ctx.m.user(uid)?.name;
    if (name === undefined && !args.length) { ctx.err(ctx.m.fs.has('/etc/alpine-release') ? `whoami: unknown uid ${uid}\n` : `whoami: cannot find name for user ID ${uid}\n`); return 1; }
    return simple(ctx, args, name ?? '');
  },
  // The name the session began with, whoever one has become since.
  logname(ctx, args) { const session = sessions(ctx.m).find(s => s.tty === ctx.sh.tty); if (!session && !args.length) return ctx.fail('no login name', 1); return simple(ctx, args, session?.user ?? ''); },
  users(ctx) { ctx.out(`${sessions(ctx.m).map(s => s.user).sort().join(' ')}\n`); },
});
