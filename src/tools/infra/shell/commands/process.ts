// Processes: finding them (pgrep, pstree, lsof, fuser), signalling them (kill, pkill, killall, renice), and how busy the computer
// is (uptime, free, vmstat). ps is in ./process-ps.ts, top in ./process-top.ts, tmux in ./process-tmux.ts.
import type { Machine, Process } from '../machine.ts';
import { SIGNALS } from '../machine.ts';
import { signalNumber, signalProcess } from '../builtins.ts';
import { cpuUse, memory, meminfo, uptimeSeconds } from '../hardware.ts';
import { programs, type Ctx } from '../shell.ts';
import { listening, ON_BOOT, SERVICE_PORTS } from '../state.ts';
import { formatDate } from '../zone.ts';
import { prepare } from '../world.ts';
import { absent, getopt } from './getopt.ts';
import { HELP } from './process-help.ts';
import { uptimeLine } from './users-who.ts';
import { callerId } from './users-db.ts';
import { beside } from './process-ps.ts';
import './process-top.ts';
import './process-tmux.ts';

export const isKernel = (p: Process) => p.pid === 2 || p.ppid === 2;
export const all = (m: Machine): Process[] => [...m.procs.values()].sort((a, b) => a.pid - b.pid);
// The signal's name as these programs list them (29 is POLL there).
const NAMES = SIGNALS.map((name, n) => n === 29 ? 'POLL' : name);
const LIST = `${NAMES.slice(1, 17).join(' ')}\n${NAMES.slice(17).join(' ')}\n`;
const signalOf = (text: string) => text === 'POLL' || text === 'SIGPOLL' ? 29 : signalNumber(text);
// Sends a signal the way kill(2) does. An error's text when it may not.
export function send(ctx: Ctx, pid: number, signal: number): string | null {
  const target = ctx.m.procs.get(pid), uid = callerId(ctx) === 0 || ctx.sh.cred.uid === 0 ? 0 : ctx.sh.cred.uid;
  if (!target) return 'No such process';
  if (uid !== 0 && target.uid !== uid) return 'Operation not permitted';
  if (!isKernel(target)) signalProcess(ctx.sh, pid, signal);
  return null;
}
// Lets what a signal ended get to its end, so that the next command sees it gone.
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

// pgrep and pkill.
const PGREP = { delimiter: 'd', 'list-name': 'l', 'list-full': 'a', inverse: 'v', lightweight: 'w', count: 'c', full: 'f', pgroup: 'g', group: 'G', 'ignore-case': 'i', newest: 'n', oldest: 'o', older: 'O', parent: 'P', session: 's', 'signal=': '9', terminal: 't', euid: 'u', uid: 'U', exact: 'x', pidfile: 'F', logpidfile: 'L', runstates: 'r', 'ignore-ancestors': 'A', echo: 'e', 'require-handler': 'H', queue: 'q', help: 'h', version: 'V', 'cgroup=': 'C', 'ns=': 'N', 'nslist=': 'N' };
async function pgrep(ctx: Ctx, args: string[]): Promise<number> {
  const { m, name } = ctx, killing = name === 'pkill', hint = `Try \`${name} --help' for more information.\n`;
  let signal = 15;
  if (killing) for (const [k, arg] of args.entries()) { const n = /^-[A-Z0-9]/.test(arg) ? signalOf(arg.slice(1)) : -1; if (n >= 0 && !/^-[A-Z]$/.test(arg)) { signal = n; args = args.filter((_, j) => j !== k); break; } }
  const { list, rest, error } = getopt(args, killing ? 'eq:HcfF:g:G:hiLnoO:P:r:s:t:u:U:vVxA' : 'd:lavwcfF:g:G:hiLnoO:P:r:s:t:u:U:VxA', PGREP);
  if (error) { ctx.err(`${name}: ${error}\n${HELP[name]}`); return 2; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (has('h')) { ctx.out(HELP[name]); return 0; }
  if (has('V')) { ctx.out(`${name} from procps-ng ${m.distro === 'ubuntu' ? '4.0.4' : '3.3.17'}\n`); return 0; }
  for (const key of ['L', 'q', 'H', 'C', 'N', 'w']) if (has(key)) return absent(ctx, key);
  if (get('9') !== undefined) { signal = signalOf(get('9')!); if (signal < 0) { ctx.err(`${name}: Unknown signal "${get('9')}".\n`); return 2; } }
  if (rest.length > 1) { ctx.err(`${name}: only one pattern can be provided\n${hint}`); return 2; }
  if (!rest.length && !['u', 'U', 'G', 'g', 'P', 's', 't', 'F', 'r', 'O'].some(has)) { ctx.err(`${name}: no matching criteria specified\n${hint}`); return 2; }
  const ids = (key: string, find: (text: string) => number | undefined, what: string): number[] | null => {
    if (!has(key)) return [];
    const out: number[] = [];
    for (const text of get(key)!.split(',')) { const id = /^\d+$/.test(text) ? Number(text) : find(text); if (id === undefined) { ctx.err(`${name}: invalid ${what} name: ${text}\n`); return null; } out.push(id); }
    return out;
  };
  const euids = ids('u', text => m.user(text)?.uid, 'user'), uids = ids('U', text => m.user(text)?.uid, 'user'), gids = ids('G', text => m.group(text)?.gid, 'group'), parents = ids('P', () => undefined, 'process'), leaders = ids('g', () => undefined, 'process group');
  if (!euids || !uids || !gids || !parents || !leaders) return 2;
  const pattern = rest[0] ?? '';
  if (!has('f') && pattern.length > 15) ctx.err(`${name}: pattern that searches for process name longer than 15 characters will result in zero matches\nTry \`${name} -f' option to match against the complete command line.\n`);
  let re: RegExp;
  try { re = new RegExp(has('x') ? `^(?:${pattern})$` : pattern, has('i') ? 'i' : ''); } catch { ctx.err(`${name}: Unmatched ( or \\(\n`); return 2; }
  const me = ctx.sh.running?.pid, file = get('F');
  let pids: number[] | null = null;
  if (file !== undefined) { const text = m.fs.has(ctx.sh.path(file), ctx.sh.cred); if (!text) { ctx.err(`${name}: pidfile not valid\n${hint}`); return 1; } pids = [Number(m.fs.text(text).trim())]; }
  const fits = (p: Process) => (!has('u') || euids.includes(p.uid)) && (!has('U') || uids.includes(p.uid)) && (!has('G') || gids.includes(m.user(p.uid)?.gid ?? -1)) && (!has('P') || parents.includes(p.ppid)) && (!has('g') || leaders.includes(p.pgid))
    && (!has('t') || get('t')!.split(',').includes(p.tty)) && (!has('r') || get('r')!.includes(p.stat[0])) && (!has('O') || m.now() - p.start > Number(get('O')) * 1000) && (!pids || pids.includes(p.pid)) && re.test(has('f') && !isKernel(p) ? p.args : p.comm.slice(0, 15));
  let found = all(m).filter(p => p.pid !== me && fits(p) !== has('v'));
  if (has('A')) { let at = me; while (at) { const pid: number = at; found = found.filter(p => p.pid !== pid); at = m.procs.get(pid)?.ppid; } }
  if (has('n')) found = found.sort((a, b) => a.start - b.start || a.pid - b.pid).slice(-1);
  if (has('o')) found = found.sort((a, b) => a.start - b.start || a.pid - b.pid).slice(0, 1);
  if (killing) {
    let done = 0;
    for (const p of found) {
      const wrong = send(ctx, p.pid, signal);
      if (wrong) { ctx.err(`pkill: killing pid ${p.pid} failed: ${wrong}\n`); continue; }
      done++;
      if (has('e')) ctx.out(`${p.comm} killed (pid ${p.pid})\n`);
    }
    if (has('c')) ctx.out(`${found.length}\n`);
    await settle();
    return done ? 0 : 1;
  }
  if (has('c')) ctx.out(`${found.length}\n`);
  else if (found.length) ctx.out(`${found.map(p => has('a') ? `${p.pid} ${p.args}` : has('l') ? `${p.pid} ${p.comm}` : String(p.pid)).join(get('d') ?? '\n')}\n`);
  return found.length ? 0 : 1;
}

async function killall(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  let signal = 15;
  const words: string[] = [];
  for (const arg of args) { if (/^-([A-Z]{2,}|\d+)$/.test(arg)) { signal = signalOf(arg.slice(1)); if (signal < 0) { ctx.err(`${arg.slice(1)}: unknown signal; killall -l lists signals.\n`); return 1; } } else words.push(arg); }
  const { list, rest, error } = getopt(words, 'eIgy:o:ilqrs:u:vVwn:Z:', { exact: 'e', 'ignore-case': 'I', 'process-group': 'g', 'younger-than': 'y', 'older-than': 'o', interactive: 'i', list: 'l', quiet: 'q', regexp: 'r', signal: 's', user: 'u', verbose: 'v', version: 'V', wait: 'w', ns: 'n', context: 'Z' });
  if (error) { ctx.err(`killall: ${error}\n${HELP.killall}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (has('l')) { ctx.out(LIST); return 0; }
  if (has('V')) { ctx.err('killall (PSmisc) 23.7\n'); return 0; }
  for (const key of ['g', 'y', 'o', 'n', 'Z']) if (has(key)) return absent(ctx, key);
  if (has('s')) { signal = signalOf(get('s')!); if (signal < 0) { ctx.err(`${get('s')}: unknown signal; killall -l lists signals.\n`); return 1; } }
  const user = has('u') ? m.user(get('u')!) : undefined;
  if (has('u') && !user) { ctx.err(`Cannot find user ${get('u')}\n`); return 1; }
  if (!rest.length && !user) { ctx.err(HELP.killall); return 1; }
  let status = 0;
  const me = ctx.sh.running?.pid;
  for (const name of rest.length ? rest : [null]) {
    const same = (p: Process) => {
      if (name === null) return true;
      if (name.includes('/')) return p.args.split(' ')[0] === name;
      const [a, b] = has('I') ? [p.comm.toLowerCase(), name.toLowerCase()] : [p.comm, name];
      if (has('r')) { try { return new RegExp(name, has('I') ? 'i' : '').test(p.comm); } catch { return false; } }
      // A name cut at 15 characters is compared with the command's own.
      return a === b.slice(0, 15) && (b.length <= 15 || p.args.split(' ')[0].split('/').pop() === name) || (a.length === 15 && p.args.split(' ')[0].split('/').pop() === name);
    };
    let killed = 0;
    for (const p of all(m).filter(entry => entry.pid !== me && !isKernel(entry) && (!user || entry.uid === user.uid) && same(entry))) {
      if (has('i') && !/^y/i.test(await ctx.sh.host.ask(`Kill ${p.comm}(${p.pid}) ? (y/N) `) ?? '')) continue;
      const wrong = send(ctx, p.pid, signal);
      if (wrong) { ctx.err(`${name === null ? p.comm : name}(${p.pid}): ${wrong}\n`); continue; }
      killed++;
      if (has('v')) ctx.err(`Killed ${p.comm}(${p.pid}) with signal ${signal}\n`);
    }
    if (!killed) { if (!has('q')) ctx.err(name === null ? '' : `${name}: no process found\n`); status = 1; }
  }
  await settle();
  return status;
}

// kill as a program (/usr/bin/kill, sudo kill); typed alone it is the shell's own.
async function kill(ctx: Ctx, args: string[]): Promise<number> {
  const shown = ctx.sh.running?.args.split(' ')[0] ?? 'kill', usage = () => { ctx.err(HELP.kill); return 1; };
  let signal = 15;
  const [first] = args;
  if (first === undefined) return usage();
  if (first === '-h' || first === '--help') { ctx.out(HELP.kill); return 0; }
  if (first === '-L' || first === '--table') { let text = ''; NAMES.slice(1).forEach((name, i) => { text += `${String(i + 1).padStart(2)} ${name.padEnd(8)}`; if ((i + 1) % 7 === 0) text = `${text.trimEnd()}\n`; }); ctx.out(`${text}\n`); return 0; }
  const listed = /^(?:-l|--list=?)(.*)$/.exec(first);
  if (listed) {
    const spec = listed[1] || args[1];
    if (!spec) { ctx.out(LIST); return 0; }
    const n = signalOf(spec);
    if (n < 0) { ctx.err(`${shown}: unknown signal name ${spec}\n`); return 1; }
    ctx.out(`${/^\d+$/.test(spec) ? NAMES[n > 128 ? n - 128 : n] ?? '' : n}\n`);
    return 0;
  }
  if (first === '-s' || first === '--signal') { signal = signalOf(args[1] ?? ''); if (signal < 0) { ctx.err(`${shown}: unknown signal name ${args[1] ?? ''}\n`); return usage(); } args = args.slice(2); }
  else if (first === '--') args = args.slice(1);
  else if (/^-./.test(first)) { signal = signalOf(first.slice(1)); if (signal < 0) { ctx.err(`${shown}: invalid argument ${first[1]}\n`); return usage(); } args = args.slice(1); }
  if (!args.length) return usage();
  let status = 0;
  for (const arg of args) {
    if (!/^-?\d+$/.test(arg)) { ctx.err(`${shown}: failed to parse argument: '${arg}'\n`); return 1; }
    const wrong = send(ctx, Number(arg), signal);
    if (wrong) { ctx.err(`${shown}: (${arg}): ${wrong}\n`); status = 1; }
  }
  await settle();
  return status;
}

function pwdx(ctx: Ctx, args: string[]): number {
  const usage = '\nUsage:\n pwdx [options] pid...\n\nOptions:\n -h, --help     display this help and exit\n -V, --version  output version information and exit\n\nFor more details see pwdx(1).\n';
  if (args[0] === '-h' || args[0] === '--help') { ctx.out(usage); return 0; }
  if (!args.length) { ctx.err(usage); return 1; }
  let status = 0;
  for (const arg of args) {
    const id = arg.replace(/^\/proc\//, '');
    if (!/^\d+$/.test(id)) { ctx.err(`pwdx: invalid process id: ${arg}\n`); return 1; }
    const p = ctx.m.procs.get(Number(id)), uid = ctx.sh.cred.uid;
    if (!p || (uid !== 0 && p.uid !== uid)) { ctx.err(`${arg}: ${p ? 'Permission denied' : 'No such process'}\n`); status = 1; continue; }
    ctx.out(`${arg}: ${p.look?.().cwd ?? '/'}\n`);
  }
  return status;
}

function renice(ctx: Ctx, args: string[]): number {
  const { m } = ctx, hint = "Try 'renice --help' for more information.\n";
  if (args[0] === '-h' || args[0] === '--help') { ctx.out('\nUsage:\n renice [-n] <priority> [-p|--pid] <pid>...\n renice [-n] <priority>  -g|--pgrp <pgid>...\n renice [-n] <priority>  -u|--user <user>...\n\nAlter the priority of running processes.\n'); return 0; }
  const relative = args[0] === '--relative';
  if (['-n', '--priority', '--relative'].includes(args[0])) args = args.slice(1);
  if (args.length < 2) { ctx.err(`renice: not enough arguments\n${hint}`); return 1; }
  if (!/^[-+]?\d+$/.test(args[0])) { ctx.err(`renice: invalid priority '${args[0]}'\n${hint}`); return 1; }
  const given = Number(args[0]);
  let kind: 'process' | 'process group' | 'user' = 'process', status = 0;
  for (const word of args.slice(1)) {
    if (word === '-p' || word === '--pid') { kind = 'process'; continue; }
    if (word === '-g' || word === '--pgrp') { kind = 'process group'; continue; }
    if (word === '-u' || word === '--user') { kind = 'user'; continue; }
    const id = kind === 'user' ? m.user(word)?.uid ?? (/^\d+$/.test(word) ? Number(word) : undefined) : /^\d+$/.test(word) ? Number(word) : undefined;
    if (id === undefined) { ctx.err(kind === 'user' ? `renice: unknown user ${word}\n` : `renice: bad ${kind} ID value: ${word}\n`); status = 1; continue; }
    const of = all(m).filter(p => kind === 'user' ? p.uid === id : kind === 'process group' ? p.pgid === id : p.pid === id);
    const say = (why: string, what = 'set') => { ctx.err(`renice: failed to ${what} priority for ${id} (${kind} ID): ${why}\n`); status = 1; };
    if (!of.length) { say('No such process', 'get'); continue; }
    const old = Math.min(...of.map(p => p.nice)), nice = Math.max(-20, Math.min(19, relative ? old + given : given)), uid = callerId(ctx);
    if (uid !== 0 && of.some(p => p.uid !== uid)) { say('Operation not permitted'); continue; }
    if (uid !== 0 && of.some(p => nice < p.nice)) { say('Permission denied'); continue; }
    for (const p of of) p.nice = nice;
    ctx.out(`${id} (${kind} ID) old priority ${old}, new priority ${nice}\n`);
  }
  return status;
}

function uptime(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx;
  const { list, rest, error } = getopt(args, 'phsV', { pretty: 'p', help: 'h', since: 's', version: 'V' });
  if (error) { ctx.err(`uptime: ${error}\n${HELP.uptime}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key);
  if (has('h') || rest.length) { (has('h') ? ctx.out : ctx.err)(HELP.uptime); return has('h') ? 0 : 1; }
  if (has('V')) ctx.out(`uptime from procps-ng ${m.distro === 'ubuntu' ? '4.0.4' : '3.3.17'}\n`);
  else if (has('s')) ctx.out(`${formatDate(m, sh, m.bootedAt, '%Y-%m-%d %H:%M:%S')}\n`);
  else if (has('p')) {
    let left = Math.floor(uptimeSeconds(m) / 60);
    const parts: string[] = [];
    for (const [unit, size] of [['week', 10080], ['day', 1440], ['hour', 60], ['minute', 1]] as const) { const n = Math.floor(left / size); left %= size; if (n || (unit === 'minute' && !parts.length)) parts.push(`${n} ${unit}${n === 1 ? '' : 's'}`); }
    ctx.out(`up ${parts.join(', ')}\n`);
  } else ctx.out(`${uptimeLine(m, sh)}\n`);
  return 0;
}

const UNITS: Record<string, number> = { b: 1 / 1024, k: 1, m: 1024, g: 1024 ** 2, tebi: 1024 ** 3, pebi: 1024 ** 4 };
async function free(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx;
  const { list, rest, error } = getopt(args, 'bkmghtlvwLs:c:V', { bytes: 'b', kibi: 'k', mebi: 'm', gibi: 'g', human: 'h', total: 't', lohi: 'l', committed: 'v', wide: 'w', line: 'L', seconds: 's', count: 'c', si: '1', kilo: '2', mega: '3', giga: '4', tebi: '5', pebi: '6', tera: '7', peta: '8', help: '9', version: 'V' });
  if (error) { ctx.err(`free: ${error}\n${HELP.free}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (has('9') || rest.length) { (has('9') ? ctx.out : ctx.err)(HELP.free); return has('9') ? 0 : 1; }
  for (const key of ['l', 'v', 'L', '7', '8']) if (has(key)) return absent(ctx, key === '7' ? '--tera' : key === '8' ? '--peta' : key);
  const human = has('h'), si = has('1');
  const scale = (kb: number): string => {
    if (human) {
      const base = si ? 1000 : 1024, end = si ? '' : 'i';
      let value = kb * 1024, unit = 0;
      while (value >= base && unit < 4) { value /= base; unit++; }
      if (!unit) return `${value}B`;
      const letter = `${' KMGT'[unit]}${end}`;
      return value.toFixed(1).length < 4 ? `${value.toFixed(1)}${letter}` : `${Math.floor(value)}${letter}`;
    }
    const size = has('2') ? 1000 / 1024 : has('3') ? 1000 ** 2 / 1024 : has('4') ? 1000 ** 3 / 1024 : has('5') ? UNITS.tebi : has('6') ? UNITS.pebi : si ? { b: 1 / 1024, k: 1000 / 1024, m: 1000 ** 2 / 1024, g: 1000 ** 3 / 1024 }[list.findLast(([k]) => 'bkmg'.includes(k))?.[0] ?? 'k'] ?? 1 : UNITS[list.findLast(([k]) => 'bkmg'.includes(k))?.[0] ?? 'k'];
    return String(Math.floor(kb / size));
  };
  const row = (label: string, values: number[]) => `${label.padEnd(9)}${values.map(value => ` ${scale(value).padStart(11)}`).join('')}`.replace(/^(.{9}) /, '$1') + '\n';
  const show = () => {
    const x = memory(m), cache = x.cached + x.sreclaimable, wide = has('w');
    ctx.out(`${`${''.padEnd(9)}${['total', 'used', 'free', 'shared', ...wide ? ['buffers', 'cache'] : ['buff/cache'], 'available'].map(head => ` ${head.padStart(11)}`).join('')}`.replace(/^(.{9}) /, '$1')}\n`);
    ctx.out(row('Mem:', [x.total, x.used, x.free, x.shared, ...wide ? [x.buffers, cache] : [x.buffers + cache], x.available]));
    const used = x.swapTotal - x.swapFree;
    ctx.out(row('Swap:', [x.swapTotal, used, x.swapFree]));
    if (has('t')) ctx.out(row('Total:', [x.total + x.swapTotal, x.used + used, x.free + x.swapFree]));
  };
  const every = has('s') || has('c') ? Number(get('s') ?? 1) : 0, times = has('c') ? Number(get('c')) : has('s') ? Infinity : 1;
  if (Number.isNaN(every) || (has('s') && every <= 0)) { ctx.err(`free: seconds argument failed: '${get('s')}': Invalid argument\n`); return 1; }
  if (Number.isNaN(times) || times < 1) { ctx.err(`free: failed to parse count argument: '${get('c')}'\n`); return 1; }
  for (let k = 0; k < times; k++) { if (k) { ctx.out('\n'); await sh.wait(every); } show(); if (k > 200 && sh.host.instant) break; }
  return 0;
}

async function vmstat(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx;
  const { list, rest, error } = getopt(args, 'afmnsdDp:S:wtyhV', { active: 'a', forks: 'f', slabs: 'm', 'one-header': 'n', stats: 's', disk: 'd', 'disk-sum': 'D', partition: 'p', unit: 'S', wide: 'w', timestamp: 't', 'no-first': 'y', help: 'h', version: 'V' });
  if (error) { ctx.err(`vmstat: ${error}\n${HELP.vmstat}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (has('h')) { ctx.out(HELP.vmstat); return 0; }
  for (const key of ['f', 'm', 'd', 'D', 'p']) if (has(key)) return absent(ctx, key);
  for (const word of rest) if (!/^\d+$/.test(word)) { ctx.err(`vmstat: failed to parse argument: '${word}'\n`); return 1; }
  const info = Object.fromEntries(meminfo(m));
  if (has('s')) {
    const x = memory(m), up = uptimeSeconds(m) * 200, use = cpuUse(m);
    const lines: [number, string][] = [[x.total, 'K total memory'], [x.used, 'K used memory'], [info.Active, 'K active memory'], [info.Inactive, 'K inactive memory'], [x.free, 'K free memory'], [x.buffers, 'K buffer memory'], [x.cached + x.sreclaimable, 'K swap cache'], [x.swapTotal, 'K total swap'], [x.swapTotal - x.swapFree, 'K used swap'], [x.swapFree, 'K free swap'],
      [Math.round(up * 0.006), 'non-nice user cpu ticks'], [12, 'nice user cpu ticks'], [Math.round(up * 0.003), 'system cpu ticks'], [Math.round(up * use.id / 100), 'idle cpu ticks'], [Math.round(up * 0.001), 'IO-wait cpu ticks'], [Math.floor(m.bootedAt / 1000), 'boot time'], [m.nextPid, 'forks']];
    ctx.out(lines.map(([n, label]) => `${String(n).padStart(13)} ${label}\n`).join(''));
    return 0;
  }
  const unit = get('S') ?? 'K', size = ({ k: 1000 / 1024, K: 1, m: 1000 ** 2 / 1024, M: 1024 } as Record<string, number>)[unit[0]];
  if (!size) { ctx.err('vmstat: -S requires k, K, m or M (default is KiB)\n'); return 1; }
  const wide = has('w'), stamp = has('t'), old = m.distro === 'rhel';
  const head = wide ? `--procs-- -----------------------memory---------------------- ---swap-- -----io---- -system-- ${old ? '--------cpu--------' : '----------cpu----------'}${stamp ? ' -----timestamp-----' : ''}\n   r    b         swpd         free         ${has('a') ? 'inact       active' : 'buff        cache'}   si   so    bi    bo   in   cs  us  sy  id  wa  st${old ? '' : '  gu'}${stamp ? '                 JST' : ''}\n`.replace('         inact', '        inact')
    : `procs -----------memory---------- ---swap-- -----io---- -system-- ${old ? '------cpu-----' : '-------cpu-------'}${stamp ? ' -----timestamp-----' : ''}\n r  b   swpd   free  ${has('a') ? 'inact active' : ' buff  cache'}   si   so    bi    bo   in   cs us sy id wa st${old ? '' : ' gu'}${stamp ? '                 JST' : ''}\n`;
  const line = (first: boolean) => {
    const x = memory(m), use = cpuUse(m), busy = [...m.procs.values()].filter(p => p.cpu > 40 && p.stat[0] !== 'T').length;
    const k = (n: number) => String(Math.floor(n / size)), mem = [x.swapTotal - x.swapFree, x.free, ...has('a') ? [info.Inactive, info.Active] : [x.buffers, x.cached + x.sreclaimable]].map(k);
    const now = Math.floor(m.world.random() * 40), rest_ = [0, 0, first ? 38 : 0, first ? 21 : now % 3 ? 0 : 8 + now, 120 + now * 3 + busy * 300, 210 + now * 4 + busy * 90], cpu = [Math.round(use.us), Math.round(use.sy), 100 - Math.round(use.us) - Math.round(use.sy), 0, 0, ...old ? [] : [0]];
    const time = stamp ? ` ${formatDate(m, sh, m.now(), '%Y-%m-%d %H:%M:%S')}` : '', p = (value: number | string, n: number) => String(value).padStart(n);
    ctx.out(wide ? `${p(busy, 4)} ${p(0, 4)} ${mem.map(v => p(v, 12)).join(' ')} ${rest_.map((v, i) => p(v, i === 2 || i === 3 ? 5 : 4)).join(' ')} ${cpu.map(v => p(v, 3)).join(' ')}${time}\n`
      : `${p(busy, 2)} ${p(0, 2)} ${mem.map(v => p(v, 6)).join(' ')} ${rest_.map((v, i) => p(v, i === 2 || i === 3 ? 5 : 4)).join(' ')} ${cpu.map(v => p(v, 2)).join(' ')}${time}\n`);
  };
  const [every, count] = rest.map(Number), times = every ? count || Infinity : 1;
  ctx.out(head);
  if (!has('y') || !every) line(true);
  for (let k = has('y') ? 0 : 1; k < times; k++) { await sh.wait(every); if (k % 22 === 0 && k && !has('n')) ctx.out(head); line(false); if (k > 200 && sh.host.instant) break; }
  return 0;
}

// The tree of processes.
async function pstree(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  const { list, rest, error } = getopt(args, 'aAcC:gGhH:lnN:psStTuUVZ', { arguments: 'a', ascii: 'A', 'compact-not': 'c', color: 'C', 'show-pgids': 'g', vt100: 'G', 'highlight-all': 'h', 'highlight-pid': 'H', long: 'l', 'numeric-sort': 'n', 'ns-sort': 'N', 'show-pids': 'p', 'show-parents': 's', 'ns-changes': 'S', 'thread-names': 't', 'hide-threads': 'T', 'uid-changes': 'u', unicode: 'U', version: 'V', 'security-context': 'Z' });
  if (error) { ctx.err(`pstree: ${error}\n${HELP.pstree}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key);
  if (has('V')) { ctx.err('pstree (PSmisc) 23.7\n'); return 0; }
  for (const key of ['C', 'N', 'S', 'Z', 'G']) if (has(key)) return absent(ctx, key);
  const processes = [...all(m), ...await beside(ctx)], children = (pid: number) => processes.filter(p => p.ppid === pid);
  const [word] = rest;
  let roots: Process[];
  if (word === undefined) roots = [m.procs.get(1)!].filter(Boolean);
  else if (/^\d+$/.test(word)) { const p = m.procs.get(Number(word)); if (!p) return 0; roots = [p]; }
  else { const user = m.user(word); if (!user) { ctx.err(`No such user name: ${word}\n`); return 1; } roots = processes.filter(p => p.uid === user.uid && m.procs.get(p.ppid)?.uid !== user.uid); if (!roots.length) { ctx.err('No processes found.\n'); return 1; } }
  const fancy = has('U') || (!has('A') && ctx.outTty), [one, first, middle, last, bar] = fancy ? ['───', '─┬─', ' ├─', ' └─', ' │ '] : ['---', '-+-', ' |-', ' `-', ' | '];
  const label = (p: Process, parent: Process | null) => {
    const notes = [has('p') ? String(p.pid) : '', has('g') ? String(p.pgid) : '', has('u') && parent && parent.uid !== p.uid ? m.userName(p.uid) : ''].filter(Boolean).join(',');
    return has('a') ? `${p.comm}${has('p') ? `,${p.pid}` : ''}${has('u') && parent && parent.uid !== p.uid ? `,${m.userName(p.uid)}` : ''}${p.args.replace(/^\S+/, '')}` : `${p.comm}${notes ? `(${notes})` : ''}`;
  };
  const only = has('s') && word !== undefined;
  const kids = (p: Process, path: Set<number> | null) => (path ? children(p.pid).filter(c => path.has(c.pid)) : children(p.pid)).sort((a, b) => has('n') ? a.pid - b.pid : a.comm < b.comm ? -1 : a.comm > b.comm ? 1 : a.pid - b.pid);
  const draw = (p: Process, parent: Process | null, path: Set<number> | null): string[] => {
    const inside = path && !roots.includes(p) ? path : null;
    const below = kids(p, inside).map(child => draw(child, p, inside));
    if (has('a')) return [label(p, parent), ...below.flatMap((lines, k) => { const end = k === below.length - 1; return lines.map((line, n) => `  ${n === 0 ? end ? fancy ? '└─' : '`-' : fancy ? '├─' : '|-' : end ? '  ' : fancy ? '│ ' : '| '}${line}`); })];
    // The same subtree twice is drawn once: 2*[sleep].
    const groups: { lines: string[]; n: number }[] = [];
    for (const lines of below) { const same = has('p') || has('c') || has('g') ? undefined : groups.find(g => g.lines.join('\n') === lines.join('\n')); if (same) same.n++; else groups.push({ lines, n: 1 }); }
    const name = label(p, parent), pad = ' '.repeat([...name].length);
    if (!groups.length) return [name];
    return groups.flatMap(({ lines, n }, k) => {
      const start = n > 1 ? `${n}*[` : '', shown = lines.map((line, j) => `${j === 0 ? start : ' '.repeat(start.length)}${line}${j === lines.length - 1 && n > 1 ? ']' : ''}`), end = k === groups.length - 1;
      return shown.map((line, j) => j === 0 ? k === 0 ? `${name}${groups.length === 1 ? one : first}${line}` : `${pad}${end ? last : middle}${line}` : `${pad}${end ? '   ' : bar}${line}`);
    });
  };
  let path: Set<number> | null = null, tops = roots;
  if (only) { path = new Set(roots.map(p => p.pid)); let at = m.procs.get(roots[0].ppid); while (at) { path.add(at.pid); tops = [at]; at = m.procs.get(at.ppid); } }
  const wide = has('l') || !ctx.outTty ? Infinity : ctx.sh.host.columns;
  const text = tops.flatMap((p, k) => [...(k && word !== undefined && tops.length > 1 ? [''] : []), ...draw(p, null, path)]);
  ctx.out(text.map(line => `${[...line].length > wide ? `${[...line].slice(0, wide - 1).join('')}+` : line}\n`).join(''));
  return 0;
}

// Files and ports in use. A process of another user keeps them to itself, except from root.
const hidden = (ctx: Ctx, p: Process) => callerId(ctx) !== 0 && ctx.sh.cred.uid !== 0 && p.uid !== ctx.sh.cred.uid;
interface Open { p: Process; fd: string; type: string; device: string; size: string; node: string; name: string; path?: string; port?: number; proto?: string }
const portName = (port: number, proto: string) => port === 8080 ? 'http-alt' : port === 53 ? 'domain' : Object.entries(SERVICE_PORTS).find(([, ports]) => ports.includes(`${port}/${proto}`))?.[0] ?? String(port);
function opened(ctx: Ctx, p: Process, { net = false, files = true, numbers = false } = {}): Open[] {
  const { m } = ctx, out: Open[] = [];
  const file = (fd: string, path: string): Open | null => {
    const node = m.fs.has(path);
    if (!node) return null;
    const type = { f: 'REG', d: 'DIR', c: 'CHR', b: 'BLK', p: 'FIFO', s: 'unix', l: 'LNK' }[node.type];
    return { p, fd, type, device: node.type === 'c' ? node.rdev!.join(',') : '8,2', size: node.type === 'c' ? '0t0' : String(m.fs.sizeOf(node)), node: String(node.ino), name: path, path };
  };
  if (files && !isKernel(p)) {
    const held = p.look?.(), program = p.args.split(' ')[0], bin = program.startsWith('/') ? program : ['/usr/bin', '/usr/sbin'].map(dir => `${dir}/${p.comm}`).find(path => m.fs.has(path)) ?? '';
    const real = bin && m.fs.has(bin) ? m.fs.resolve(bin, { uid: 0, gid: 0, groups: [0] }, '/').path : '';
    out.push(...[file('cwd', held?.cwd ?? '/'), file('rtd', '/'), real ? file('txt', real) : null].filter(entry => entry !== null));
    const taken = new Map((held?.files ?? []).map(entry => [entry.fd, entry]));
    for (const fd of [...new Set([0, 1, 2, ...taken.keys()])].sort((a, b) => a - b)) {
      const entry = taken.get(fd), at = entry ? file(`${fd}${entry.write ? 'w' : 'r'}`, entry.path) : p.tty === '?' ? file(`${fd}${fd ? 'w' : 'r'}`, '/dev/null') : file(`${fd}u`, `/dev/${p.tty}`) ?? { p, fd: `${fd}u`, type: 'CHR', device: '136,0', size: '0t0', node: '3', name: `/dev/${p.tty}`, path: `/dev/${p.tty}` };
      if (at) out.push(at);
    }
  }
  if (net && p.unit) listening(m).filter(entry => entry.unit.name === p.unit && entry.unit.pid === p.pid).forEach((entry, k) => {
    const host = !entry.addr || /^(0\.0\.0\.0|\*|\[?::\]?)$/.test(entry.addr) ? '*' : entry.addr.replace(/%.*/, '').replace(/^127\.0\.0\.1$/, numbers ? '127.0.0.1' : 'localhost');
    out.push({ p, fd: `${3 + k}u`, type: entry.addr?.includes(':') ? 'IPv6' : 'IPv4', device: String(20000 + p.pid * 3 + k), size: '0t0', node: entry.proto.toUpperCase(), name: `${host}:${numbers ? entry.port : portName(entry.port, entry.proto)}${entry.proto === 'tcp' ? ' (LISTEN)' : ''}`, port: entry.port, proto: entry.proto });
  });
  return out;
}
function lsof(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx;
  // +D dir, and -i with or without its address.
  const words: string[] = [], under: { path: string; deep: boolean }[] = [];
  for (let k = 0; k < args.length; k++) {
    const dir = /^\+([dD])(.*)$/.exec(args[k]);
    if (dir) { under.push({ path: sh.path(dir[2] || args[++k] || ''), deep: dir[1] === 'D' }); continue; }
    if (/^-[nPa]*i$/.test(args[k])) { const next = args[k + 1], takes = next !== undefined && /^([46]?(tcp|udp)?(@[\w.]+)?:?[\w,-]*)$/i.test(next) && /^([46]|tcp|udp|:|@|[46]?(tcp|udp))/i.test(next) && !m.fs.has(next, sh.cred, sh.cwd); words.push(...args[k].length > 2 ? [args[k].slice(0, -1)] : [], takes ? `-i${args[++k]}` : '-i*'); continue; }
    words.push(args[k].replace(/^-([nPa]+)(i.+)$/, '-$2 -$1').split(' ')[0]);
    const both = /^-([nPa]+)(i.+)$/.exec(args[k]);
    if (both) words.push(`-${both[1]}`);
  }
  const { list, rest, error } = getopt(words, 'ac:d:hi:lnNoOPp:Rs:tu:UvVwX');
  if (error) { ctx.err(`lsof: ${error.replace('invalid option -- ', 'illegal option character: ').replace(/'/g, '')}\n使い方: lsof [-a] [-c 名前] [-i[:ポート]] [-n] [-P] [-p PID] [-s状態] [-t] [-u ユーザー] [+D ディレクトリ] [ファイル...]\n`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.filter(([k]) => k === key).map(([, v]) => v);
  if (has('h')) { ctx.out('使い方: lsof [オプション] [ファイル...]\n  -i [tcp|udp][@ホスト][:ポート]  ネットワークの接続と待ち受け\n  -s TCP:LISTEN  その状態だけ    -n  ホスト名に直さない    -P  ポートを番号のまま\n  -p PID    -u ユーザー    -c 名前の始まり    -t  PIDだけ    -a  条件を全部満たすもの\n  +D ディレクトリ  その下のファイル全部\n'); return 0; }
  if (has('v')) { ctx.err('lsof version information:\n    revision: 4.95.0\n'); return 0; }
  for (const key of ['d', 'N', 'o', 'U', 'l']) if (has(key)) return absent(ctx, key);
  let status = 0;
  const targets = new Set<number>();
  for (const name of rest) { const node = m.fs.has(name, sh.cred, sh.cwd); if (node) targets.add(node.ino); else { ctx.err(`lsof: status error on ${name}: No such file or directory\n`); status = 1; } }
  if (rest.length && !targets.size) return 1;
  const users: { uid: number; not: boolean }[] = [];
  for (const name of get('u').flatMap(text => text.split(','))) { const not = name.startsWith('^'), bare = name.replace(/^\^/, ''), user = m.user(bare) ?? (/^\d+$/.test(bare) ? m.user(Number(bare)) : undefined); if (!user) { ctx.err(`lsof: can't get UID for ${bare}\n`); return 1; } users.push({ uid: user.uid, not }); }
  const net = has('i'), pids = get('p').flatMap(text => text.split(',')).map(Number);
  const conditions: ((o: Open) => boolean)[] = [];
  if (net) conditions.push(o => o.port !== undefined && get('i').some(spec => {
    const at = /^([46])?(tcp|udp)?(?:@([^:]+))?(?::(.+))?$/i.exec(spec);
    if (spec === '*' || !at) return true;
    const [, version, proto, host, port] = at;
    return (!version || o.type === `IPv${version}`) && (!proto || o.proto === proto.toLowerCase()) && (!host || o.name.startsWith('*') === false) && (!port || port.split(',').some(p => /^\d+-\d+$/.test(p) ? o.port! >= Number(p.split('-')[0]) && o.port! <= Number(p.split('-')[1]) : Number(p) === o.port || (SERVICE_PORTS[p] ?? []).includes(`${o.port}/${o.proto}`)));
  }));
  if (pids.length) conditions.push(o => pids.includes(o.p.pid));
  if (users.length) conditions.push(o => users.some(u => u.not ? o.p.uid !== u.uid : o.p.uid === u.uid));
  if (has('c')) conditions.push(o => get('c').some(name => o.p.comm.startsWith(name)));
  if (targets.size) conditions.push(o => o.path !== undefined && targets.has(m.fs.has(o.path)?.ino ?? -1));
  if (under.length) conditions.push(o => o.path !== undefined && under.some(dir => o.path === dir.path || (dir.deep ? o.path!.startsWith(`${dir.path}/`) : o.path!.replace(/\/[^/]*$/, '') === dir.path)));
  const states = get('s').map(text => text.split(':')[1]?.toUpperCase()).filter(Boolean);
  let found: Open[] = [];
  for (const p of all(m)) {
    if (hidden(ctx, p)) { if (!conditions.length || (pids.includes(p.pid) && !net) || (users.some(u => !u.not && u.uid === p.uid) && !net)) for (const [fd, link] of [['cwd', 'cwd'], ['rtd', 'root'], ['txt', 'exe']]) found.push({ p, fd, type: 'unknown', device: '', size: '', node: '', name: `/proc/${p.pid}/${link} (readlink: Permission denied)` }); continue; }
    for (const o of opened(ctx, p, { net: true, numbers: has('P') || has('n') })) {
      if (o.port !== undefined && has('P') !== has('n')) o.name = has('P') ? o.name.replace('127.0.0.1', 'localhost') : o.name.replace(/:\d+/, `:${portName(o.port, o.proto!)}`);
      if (!conditions.length || (has('a') ? conditions.every(fits => fits(o)) : conditions.some(fits => fits(o)))) found.push(o);
    }
  }
  if (states.length) found = found.filter(o => o.proto !== 'tcp' || states.includes('LISTEN'));
  if (!found.length) return 1;
  if (has('t')) { ctx.out([...new Set(found.map(o => o.p.pid))].map(pid => `${pid}\n`).join('')); return status; }
  // The descriptor: its number, how it is open, and a place for a lock.
  const fd = (text: string) => { const at = /^(\d+)([a-z])$/.exec(text); return at ? `${at[1].padStart(4)}${at[2]} ` : `${text.padStart(4)}  `; };
  const cells = [['COMMAND', 'PID', 'USER', '  FD  ', 'TYPE', 'DEVICE', 'SIZE/OFF', 'NODE', 'NAME'], ...found.map(o => [o.p.comm.slice(0, 9), String(o.p.pid), m.userName(o.p.uid), fd(o.fd), o.type, o.device, o.size, o.node, o.name])];
  const width = (k: number) => Math.max(...cells.map(line => line[k].length));
  const widths = Array.from({ length: 9 }, (_, k) => width(k));
  ctx.out(cells.map(line => `${line[0].padEnd(Math.max(7, widths[0]))} ${line.slice(1, 8).map((cell, k) => cell.padStart(widths[k + 1])).join(' ')} ${line[8]}\n`).join(''));
  return status;
}

async function fuser(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx;
  let signal = 9, space = 'file';
  const words: string[] = [];
  for (const arg of args) { if (/^-([A-Z]{2,}|\d+)$/.test(arg) && !/^-[46]$/.test(arg)) { signal = signalOf(arg.slice(1)); if (signal < 0) { ctx.err(`${arg.slice(1)}: unknown signal; fuser -l lists signals.\n`); return 1; } } else words.push(arg); }
  const { list, rest, error } = getopt(words, 'aiIklmMn:suvwV46c', { all: 'a', interactive: 'i', inode: 'I', kill: 'k', 'list-signals': 'l', mount: 'm', ismountpoint: 'M', namespace: 'n', silent: 's', user: 'u', verbose: 'v', writeonly: 'w', version: 'V', ipv4: '4', ipv6: '6' });
  const letter = error && /^invalid option -- '([A-Z])'$/.exec(error);
  if (letter) { ctx.err(`${letter[1]}: unknown signal; fuser -l lists signals.\n`); return 1; }
  if (error) { ctx.err(`fuser: ${error}\n${HELP.fuser}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key);
  if (has('l')) { ctx.out(LIST); return 0; }
  if (has('V')) { ctx.err('fuser (PSmisc) 23.7\n'); return 0; }
  if (has('n')) { space = list.findLast(([k]) => k === 'n')![1]; if (!['file', 'tcp', 'udp'].includes(space)) { ctx.err('Invalid namespace name\n'); return 1; } }
  if (!rest.length) { ctx.err(`No process specification given\n${HELP.fuser}`); return 1; }
  let any = false, headed = false;
  const kill_: Process[] = [];
  for (const name of rest) {
    const port = /^(\w+)\/(tcp|udp)$/.exec(name), proto = port?.[2] ?? (space === 'file' ? null : space);
    const found: { p: Process; access: string }[] = [];
    let shown = name;
    if (proto) {
      const word = port?.[1] ?? name, n = /^\d+$/.test(word) ? Number(word) : Number((SERVICE_PORTS[word] ?? [])[0]?.split('/')[0]);
      if (!n) { ctx.err(`Cannot resolve local port ${word}: Servname not supported for ai_socktype\n`); return 1; }
      shown = `${word}/${proto}`;
      for (const p of all(m)) if (!hidden(ctx, p) && opened(ctx, p, { net: true, files: false }).some(o => o.port === n && o.proto === proto)) found.push({ p, access: 'F' });
    } else {
      const at = m.fs.has(name, sh.cred, sh.cwd);
      if (!at) { ctx.err(`Specified filename ${name} does not exist.\n`); continue; }
      shown = m.fs.resolve(name, sh.cred, sh.cwd).path;
      for (const p of all(m)) {
        if (hidden(ctx, p) || isKernel(p) || p.pid === sh.running?.pid) continue;
        const marks = new Set<string>();
        for (const o of opened(ctx, p)) { const node = m.fs.has(o.path!); if (!node || (has('m') || has('c') ? !(`${o.path}/`.startsWith(shown === '/' ? '/' : `${shown}/`)) : node.ino !== at.ino)) continue; marks.add(o.fd === 'cwd' ? 'c' : o.fd === 'rtd' ? 'r' : o.fd === 'txt' ? 'e' : o.fd.endsWith('w') || o.fd.endsWith('u') ? 'F' : 'f'); }
        if (marks.size) found.push({ p, access: [...marks].join('') });
      }
    }
    if (!found.length) { if (has('a')) ctx.err(`${shown}:\n`); continue; }
    any = true;
    if (has('s')) { /* says nothing */ } else if (has('v')) {
      if (!headed) { ctx.err('                     USER        PID ACCESS COMMAND\n'); headed = true; }
      found.forEach(({ p, access }, k) => ctx.err(`${(k ? '' : `${shown}:`).padEnd(20)} ${m.userName(p.uid).padEnd(8)} ${String(p.pid).padStart(6)} ${['F', 'r', 'c', 'e', 'm'].map(mark => access.includes(mark) || (mark === 'F' && access.includes('f')) ? access.includes('f') && mark === 'F' ? 'f' : mark : '.').join('').padEnd(5)} ${p.comm}\n`));
    } else {
      ctx.err(`${shown}:`.padEnd(20));
      for (const { p, access } of found) { ctx.out(String(p.pid).padStart(6)); ctx.err(access.replace(/F/, '').replace(/f/, '') + (has('u') ? `(${m.userName(p.uid)})` : '')); }
      ctx.err('\n');
    }
    if (has('k')) kill_.push(...found.map(entry => entry.p));
  }
  for (const p of kill_) {
    if (has('i') && !/^y/i.test(await sh.host.ask(`Kill process ${p.pid} ? (y/N) `) ?? '')) continue;
    const wrong = send(ctx, p.pid, signal);
    if (wrong) ctx.err(`Could not kill process ${p.pid}: ${wrong}\n`);
  }
  if (kill_.length) await settle();
  return any ? 0 : 1;
}

programs({ pgrep, pkill: pgrep, pidof, pwdx, killall, kill, renice, uptime, free, vmstat, pstree, lsof, fuser });
function pidof(ctx: Ctx, args: string[]): number {
  const names = args.filter(arg => !arg.startsWith('-')), flags = args.filter(arg => arg.startsWith('-')).join('');
  let found = all(ctx.m).filter(p => p.pid !== ctx.sh.running?.pid && !isKernel(p) && names.some(name => p.comm === name.split('/').pop()!.slice(0, 15) || p.args.split(' ')[0] === name || p.args.split(' ')[0].split('/').pop() === name)).reverse();
  if (flags.includes('s')) found = found.slice(0, 1);
  if (!found.length) return 1;
  if (!flags.includes('q')) ctx.out(`${found.map(p => p.pid).join(' ')}\n`);
  return 0;
}

// The kernel's own threads, and the first process.
const THREADS: [number, string, string, number][] = [
  [3, 'pool_workqueue_release', 'S', 0], [4, 'kworker/R-rcu_g', 'I<', -20], [5, 'kworker/R-slub_', 'I<', -20], [6, 'kworker/R-netns', 'I<', -20], [9, 'kworker/0:0H-events_highpri', 'I<', -20], [11, 'kworker/R-mm_pe', 'I<', -20], [12, 'rcu_tasks_kthread', 'I', 0],
  [15, 'ksoftirqd/0', 'S', 0], [16, 'rcu_preempt', 'I', 0], [17, 'migration/0', 'S', 0], [19, 'cpuhp/0', 'S', 0], [20, 'cpuhp/1', 'S', 0], [22, 'migration/1', 'S', 0], [23, 'ksoftirqd/1', 'S', 0], [25, 'kworker/1:0H-events_highpri', 'I<', -20], [26, 'kdevtmpfs', 'S', 0], [28, 'kauditd', 'S', 0],
  [30, 'khungtaskd', 'S', 0], [31, 'oom_reaper', 'S', 0], [33, 'kcompactd0', 'S', 0], [34, 'ksmd', 'SN', 5], [35, 'khugepaged', 'SN', 19], [44, 'kswapd0', 'S', 0], [61, 'scsi_eh_0', 'S', 0], [118, 'kworker/0:2-events', 'I', 0], [124, 'kworker/1:3-mm_percpu_wq', 'I', 0], [131, 'kworker/u4:3-events_unbound', 'I', 0],
];
export function kernelThreads(m: Machine) {
  if (!m.procs.has(1)) m.spawn({ pid: 1, ppid: 0, args: m.distro === 'ubuntu' ? '/sbin/init' : '/usr/lib/systemd/systemd --switched-root --system --deserialize 31', comm: 'systemd', stat: 'Ss', rss: 12800, vsz: 168000, start: m.bootedAt });
  const thread = (pid: number, name: string, stat: string, nice: number, ppid = 2) => { if (!m.procs.has(pid)) m.spawn({ pid, ppid, pgid: 0, sid: 0, args: `[${name}]`, comm: name.slice(0, 15), stat, nice, rss: 0, vsz: 0, start: m.bootedAt }); };
  thread(2, 'kthreadd', 'S', 0, 0);
  for (const [pid, name, stat, nice] of THREADS) thread(pid, name, stat, nice);
  if (m.distro === 'ubuntu') thread(222, 'jbd2/sda2-8', 'S', 0); else thread(526, 'xfsaild/dm-0', 'S', 0);
}
prepare(kernelThreads);
ON_BOOT.push(kernelThreads);
