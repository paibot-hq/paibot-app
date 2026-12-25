// ps, with the columns, choices of processes and layouts of procps-ng 4.
import type { Machine, Process } from '../machine.ts';
import { cpuSeconds, MEM_TOTAL } from '../hardware.ts';
import { BUILTINS, programs, type Ctx } from '../shell.ts';
import { formatDate } from '../zone.ts';
import { absent } from './getopt.ts';

const USAGE = `
Usage:
 ps [options]

 Try 'ps --help <simple|list|output|threads|misc|all>'
  or 'ps --help <s|l|o|t|m|a>'
 for additional help text.

For more details see ps(1).
`;
interface Column { name: string; head: string; width: number; right: boolean; get(p: Process): string; sort?(p: Process): number | string }

// The session leader a process belongs to: the nearest above it that leads one on its terminal.
export function leader(m: Machine, p: Process): number {
  if (p.sid !== p.pid) return p.sid;
  let at: Process | undefined = p;
  for (let k = 0; at && k < 40; k++) { if (at.stat.includes('s')) return at.pid; const above: Process | undefined = m.procs.get(at.ppid); if (!above || above.tty !== p.tty) break; at = above; }
  return p.tty === '?' ? p.pid : at?.pid ?? p.pid;
}
const clockTime = (seconds: number) => { const s = Math.floor(seconds), d = Math.floor(s / 86400); return `${d ? `${d}-` : ''}${[Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':')}`; };
const shortTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

function columns(ctx: Ctx): Record<string, Column> {
  const { m, sh } = ctx, table: Record<string, Column> = {};
  const column = (names: string, head: string, width: number, right: boolean, get: (p: Process) => string, sort?: (p: Process) => number | string) => { for (const name of names.split(' ')) table[name] = { name, head, width, right, get, sort }; };
  const user = (uid: number) => m.userName(uid), root = sh.cred.uid === 0, number = (get: (p: Process) => number) => [(p: Process) => String(get(p)), get] as const;
  const elapsed = (p: Process) => Math.max(0, Math.floor((m.now() - p.start) / 1000)), group = (p: Process) => m.user(p.uid)?.gid ?? 0;
  const etime = (s: number) => `${s >= 86400 ? `${Math.floor(s / 86400)}-` : ''}${s >= 3600 ? `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:` : ''}${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  // Today's by the clock, this year's by the day.
  const began = (p: Process, wide = false) => { const same = formatDate(m, sh, p.start, '%F') === formatDate(m, sh, m.now(), '%F') || m.now() - p.start < 86400_000 && !wide; return formatDate(m, sh, p.start, same ? wide ? '%H:%M:%S' : '%H:%M' : wide ? '  %b %d' : '%b%d'); };
  const wait = (p: Process) => p.stat[0] === 'R' || (!root && p.uid !== sh.cred.uid) ? '-' : /^(-?(ba|da)?sh|su|sudo)$/.test(p.comm) ? 'do_wait' : p.comm === 'sleep' ? 'hrtimer_nanosleep' : p.ppid === 2 ? 'kthread' : p.stat[0] === 'T' ? 'do_signal_stop' : 'ep_poll';
  const nice = (p: Process) => p.comm.startsWith('migration/') ? '-' : String(p.nice);
  column('pid tgid', 'PID', 7, true, ...number(p => p.pid)); column('ppid', 'PPID', 7, true, ...number(p => p.ppid)); column('pgid pgrp', 'PGID', 7, true, ...number(p => p.ppid === 2 || p.pid === 2 ? 0 : p.pgid)); column('sid sess session', 'SID', 7, true, ...number(p => p.ppid === 2 || p.pid === 2 ? 0 : leader(m, p)));
  column('lwp tid spid', 'LWP', 7, true, ...number(p => p.pid)); table.tid.head = 'TID'; table.spid.head = 'SPID';
  column('tpgid', 'TPGID', 7, true, p => p.tty === '?' ? '-1' : String([...m.procs.values()].filter(q => q.tty === p.tty && q.stat.includes('+')).at(-1)?.pid ?? p.pid));
  column('tty tt', 'TT', 8, false, p => p.tty, p => p.tty); column('tname', 'TTY', 8, false, p => p.tty, p => p.tty);
  column('stat', 'STAT', 4, false, p => p.nice && !/[N<]/.test(p.stat) ? `${p.stat[0]}${p.nice < 0 ? '<' : 'N'}${p.stat.slice(1)}` : p.stat, p => p.stat); column('s state', 'S', 1, false, p => p.stat[0], p => p.stat);
  column('user euser uname', 'USER', 8, false, p => user(p.uid), p => user(p.uid)); column('ruser', 'RUSER', 8, false, p => user(p.uid), p => user(p.uid)); table.euser = { ...table.user, head: 'EUSER' };
  column('group egroup', 'GROUP', 8, false, p => m.groupName(group(p)), p => m.groupName(group(p))); column('rgroup', 'RGROUP', 8, false, p => m.groupName(group(p)));
  column('uid euid', 'UID', 5, true, ...number(p => p.uid)); table.euid = { ...table.uid, head: 'EUID' }; column('ruid', 'RUID', 5, true, ...number(p => p.uid)); column('gid egid', 'GID', 5, true, ...number(group));
  column('ni nice', 'NI', 3, true, nice, p => p.nice); column('pri', 'PRI', 3, true, ...number(p => 19 - p.nice));
  column('%cpu pcpu', '%CPU', 4, true, p => p.cpu.toFixed(1), p => p.cpu); column('c cp', 'C', 2, true, ...number(p => Math.min(99, Math.floor(p.cpu))));
  column('%mem pmem', '%MEM', 4, true, p => (Math.floor(p.rss * 1000 / MEM_TOTAL) / 10).toFixed(1), p => p.rss);
  column('vsz vsize', 'VSZ', 6, true, ...number(p => p.vsz)); column('rss rssize rsz', 'RSS', 5, true, ...number(p => p.rss)); column('sz', 'SZ', 5, true, ...number(p => Math.round(p.vsz / 4)));
  column('etime', 'ELAPSED', 11, true, p => etime(elapsed(p)), p => elapsed(p)); column('etimes', 'ELAPSED', 7, true, ...number(elapsed));
  column('time cputime', 'TIME', 8, true, p => clockTime(cpuSeconds(m, p)), p => cpuSeconds(m, p)); column('times cputimes', 'TIME', 8, true, ...number(p => Math.floor(cpuSeconds(m, p)))); column('bsdtime', 'TIME', 6, true, p => shortTime(cpuSeconds(m, p)), p => cpuSeconds(m, p));
  const command = (p: Process) => p.args;
  column('comm', 'COMMAND', 15, false, p => p.comm, p => p.comm); column('ucmd ucomm', 'CMD', 15, false, p => p.comm, p => p.comm); column('fname', 'COMMAND', 8, false, p => p.comm.slice(0, 8), p => p.comm);
  column('args command', 'COMMAND', 27, false, command, command); column('cmd', 'CMD', 27, false, command, command);
  column('lstart', 'STARTED', 24, true, p => formatDate(m, sh, p.start, '%a %b %e %H:%M:%S %Y'), p => p.start); column('start', 'STARTED', 8, true, p => began(p, true), p => p.start); column('stime', 'STIME', 5, false, p => began(p), p => p.start); column('start_time bsdstart', 'START', 5, false, p => began(p), p => p.start);
  column('wchan', 'WCHAN', 6, false, wait); column('nlwp thcount', 'NLWP', 4, true, () => '1'); column('psr', 'PSR', 3, true, ...number(p => p.pid % 2)); column('cls class policy', 'CLS', 3, false, p => p.comm.startsWith('migration/') ? 'FF' : 'TS'); column('rtprio', 'RTPRIO', 6, true, p => p.comm.startsWith('migration/') ? '99' : '-');
  column('f flags flag', 'F', 1, true, p => p.ppid === 2 || p.pid === 2 ? '1' : p.stat[0] === 'R' ? '0' : p.uid === 0 && p.pid !== 1 ? '4' : p.pid === 1 ? '4' : '0');
  column('unit', 'UNIT', 31, false, p => p.unit ?? (p.pid === 1 ? 'init.scope' : p.tty !== '?' ? 'session-1.scope' : '-'));
  column('_addr', 'ADDR SZ', 7, true, p => `- ${String(Math.round(p.vsz / 4)).padStart(5)}`); column('_uid', 'UID', 8, false, p => user(p.uid)); column('_pri', 'PRI', 3, true, ...number(p => 80 + p.nice)); column('_bpri', 'PRI', 3, true, ...number(p => 20 + p.nice));
  return table;
}
const LAYOUTS: Record<string, string> = {
  plain: 'pid tname time ucmd', bsd: 'pid tname stat bsdtime args', u: 'user pid %cpu %mem vsz rss tname stat bsdstart bsdtime args', f: '_uid pid ppid c stime tname time cmd', F: '_uid pid ppid c sz rss psr stime tname time cmd',
  l: 'f s uid pid ppid c _pri ni _addr wchan tname time ucmd', ly: 's uid pid ppid c _pri ni rss sz wchan tname time ucmd', bl: 'f uid pid ppid _bpri ni vsz rss wchan stat tname bsdtime args', j: 'pid pgid sid tname time ucmd', bj: 'ppid pid pgid sid tname tpgid stat uid bsdtime args', jf: '_uid pid ppid pgid sid c stime tname time cmd',
};

// The rest of a pipe the ps stands in: those run at the same time as it on a real computer (ps aux | grep x shows the grep).
export async function beside(ctx: Ctx): Promise<Process[]> {
  const { sh, m } = ctx, out: Process[] = [], own = sh.running;
  let pid = m.nextPid;
  for (const command of sh.later) {
    if (command.t !== 'simple' || command.words.some(word => word.some(seg => seg.t === 'cmd'))) continue;
    const words = await sh.fields(command.words);
    if (!words.length || BUILTINS.has(words[0]) || sh.functions.has(words[0]) || typeof sh.find(words[0]) === 'string') continue;
    out.push({ pid: pid++, ppid: sh.origin?.pid ?? sh.pid, pgid: own?.pgid ?? pid, sid: own?.sid ?? pid, uid: words[0] === 'sudo' ? 0 : own?.uid ?? sh.cred.uid, tty: sh.tty, stat: 'S+', start: m.now(), cpu: 0, comm: words[0].split('/').pop()!.slice(0, 15), args: words.join(' '), vsz: 6500, rss: 2300, nice: 0 });
  }
  return out;
}

async function ps(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, table = columns(ctx);
  const fail = (message: string) => { ctx.err(`error: ${message}\n${USAGE}`); return 1; };
  let every = false, a = false, x = false, negate = false, running = false, bsd = false, layout = 'plain', forest: '' | 'tree' | 'indent' = '', headers = true, wide = 0, y = false, full = false, leaders: '' | 'a' | 'd' = '';
  const picks: ((p: Process) => boolean)[] = [], sorts: { key: string; down: boolean }[] = [], format: Column[] = [], extra: string[] = [];
  const addFormat = (text: string): string | null => {
    // name=heading; an empty heading for every column leaves the first line out.
    for (const part of text.split(',').flatMap(piece => piece.includes('=') ? [piece] : piece.split(/\s+/)).filter(Boolean)) {
      const eq = part.indexOf('='), [name, width] = (eq < 0 ? part : part.slice(0, eq)).trim().split(':'), found = table[name.toLowerCase()];
      if (!found || name.startsWith('_')) return `unknown user-defined format specifier "${name}"`;
      const head = eq >= 0 ? part.slice(eq + 1) : found.head;
      format.push({ ...found, head, width: Math.max(width ? Number(width) : found.width, width ? 0 : head.length) });
    }
    return null;
  };
  const addSort = (text: string): boolean => { for (const part of text.split(',')) { const key = part.replace(/^[-+]/, '').toLowerCase(); if (!table[key]?.sort) return false; sorts.push({ key, down: part.startsWith('-') }); } return true; };
  const numbers = (text: string) => { const list = text.split(/[\s,]+/).filter(Boolean); return list.every(n => /^\d+$/.test(n)) && list.length ? list.map(Number) : null; };
  const pickPids = (text: string) => { const list = numbers(text); if (!list) return false; picks.push(p => list.includes(p.pid)); return true; };
  const pickUsers = (text: string): boolean => { const list = text.split(/[\s,]+/).map(name => m.user(name)?.uid ?? (/^\d+$/.test(name) ? Number(name) : -1)); if (list.includes(-1)) return false; picks.push(p => list.includes(p.uid)); return true; };
  const pickTty = (text: string) => { const list = text.split(',').map(name => name.replace(/^\/dev\//, '').replace(/^(\d+)$/, 'pts/$1')); picks.push(p => list.includes(p.tty)); };

  // -aux is read as aux, as there is no user named x.
  const queue = args.map(arg => /^-a[ux]+[fhw]*$/.test(arg) ? arg.slice(1) : arg);
  while (queue.length) {
    const arg = queue.shift()!;
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('='), name = arg.slice(2, eq < 0 ? undefined : eq), value = () => eq >= 0 ? arg.slice(eq + 1) : queue.shift();
      if (name === 'help') { ctx.out(USAGE); return 0; }
      if (name === 'version') { ctx.out(`ps from procps-ng ${m.distro === 'ubuntu' ? '4.0.4' : '3.3.17'}\n`); return 0; }
      if (name === 'forest') forest = 'tree';
      else if (/^no-?head(ers?|ings?)$/.test(name)) headers = false;
      else if (name === 'headers') headers = true;
      else if (name === 'sort') { if (!addSort(value() ?? '')) return fail('unknown sort specifier'); }
      else if (name === 'format') { const bad = addFormat(value() ?? ''); if (bad) return fail(bad); }
      else if (name === 'pid' || name === 'ppid') { const list = numbers(value() ?? ''); if (!list) return fail(`process ID list syntax error`); picks.push(p => list.includes(name === 'pid' ? p.pid : p.ppid)); }
      else if (name === 'user' || name === 'User') { if (!pickUsers(value() ?? '')) return fail('user name does not exist'); }
      else if (name === 'tty') pickTty(value() ?? '');
      else if (name === 'deselect') negate = true;
      else if (['cols', 'columns', 'width'].includes(name)) wide = -Number(value());
      else if (['rows', 'lines', 'cumulative', 'context', 'group', 'Group', 'sid', 'quick-pid', 'info'].includes(name)) return absent(ctx, `--${name}`);
      else return fail('unknown gnu long option');
      continue;
    }
    if (arg.startsWith('-') && arg.length > 1) {
      for (let k = 1; k < arg.length; k++) {
        const c = arg[k], value = () => { const rest = arg.slice(k + 1); k = arg.length; return rest || (queue[0] !== undefined && !queue[0].startsWith('-') ? queue.shift()! : ''); };
        if (c === 'e' || c === 'A') every = true;
        else if (c === 'a') leaders = 'a'; else if (c === 'd') leaders = 'd';
        else if (c === 'f') { full = true; layout = layout === 'j' ? 'jf' : 'f'; } else if (c === 'F') { full = true; layout = 'F'; wide = 1; } else if (c === 'l') layout = 'l'; else if (c === 'j') layout = full ? 'jf' : 'j'; else if (c === 'y') y = true;
        else if (c === 'H') forest = 'indent'; else if (c === 'N') negate = true; else if (c === 'w') wide = wide === 0 ? 1 : 2; else if (c === 'c') continue;
        else if (c === 'o' || c === 'O') { const text = value(); if (!text) return fail('format specification must follow -o'); if (c === 'O') { if (!format.length) format.push(...['pid'].map(name => table[name])); extra.push('s tname time command'); } const bad = addFormat(text); if (bad) return fail(bad); }
        else if (c === 'p' || c === 'q') { const text = value(); if (!text) return fail(`list of process IDs must follow -${c}`); if (!pickPids(text)) return fail('process ID list syntax error'); }
        else if (c === 'u' || c === 'U') { const text = value(); if (!text) { if (c === 'U') return fail('list of real users must follow -U'); layout = 'u'; bsd = true; continue; } if (!pickUsers(text)) return fail('user name does not exist'); }
        else if (c === 'G' || c === 'g') { const text = value(); if (!text) return fail(c === 'G' ? 'list of real groups must follow -G' : 'list of session leaders OR effective group names must follow -g'); const list = text.split(',').map(name => m.group(name)?.gid ?? Number(name)); picks.push(p => list.includes(m.user(p.uid)?.gid ?? -1) || (c === 'g' && list.includes(leader(m, p)))); }
        else if (c === 'C') { const text = value(); if (!text) return fail('list of command names must follow -C'); const list = text.split(','); picks.push(p => list.some(name => p.comm === name.slice(0, 15))); }
        else if (c === 't') { const text = value(); if (text) pickTty(text); else { picks.push(p => p.tty === sh.tty); bsd = true; layout = layout === 'plain' ? 'bsd' : layout; } }
        else if (c === 's') { const text = value(), list = numbers(text); if (!list) return fail('session ID list syntax error'); picks.push(p => list.includes(leader(m, p))); }
        else if (c === 'V') { ctx.out(`ps from procps-ng ${m.distro === 'ubuntu' ? '4.0.4' : '3.3.17'}\n`); return 0; }
        else if ('LTmMZPnx'.includes(c)) { if (c === 'x') return fail('unsupported SysV option'); return absent(ctx, c); }
        else return fail('unsupported SysV option');
      }
      continue;
    }
    if (/^\d[\d,]*$/.test(arg)) { pickPids(arg); bsd = true; if (layout === 'plain') layout = 'bsd'; continue; }
    bsd = true;
    if (layout === 'plain') layout = 'bsd';
    for (let k = 0; k < arg.length; k++) {
      const c = arg[k], value = () => { const rest = arg.slice(k + 1); k = arg.length; return rest || (queue.shift() ?? ''); };
      if (c === 'a') a = true; else if (c === 'x') x = true; else if (c === 'u') layout = 'u'; else if (c === 'l') layout = 'bl'; else if (c === 'j') layout = 'bj'; else if (c === 'f') forest = 'tree'; else if (c === 'w') wide = wide === 0 ? 1 : 2; else if (c === 'h') headers = false;
      else if (c === 'r') running = true; else if (c === 'T') picks.push(p => p.tty === sh.tty); else if (c === 'g') continue;
      else if (c === 'o') { const text = value(); if (!text) return fail('format specification must follow o'); const bad = addFormat(text); if (bad) return fail(bad); }
      else if (c === 'k') { if (!addSort(value())) return fail('unknown sort specifier'); }
      else if (c === 'p') { if (!pickPids(value())) return fail('process ID list syntax error'); }
      else if (c === 'U') { if (!pickUsers(value())) return fail('user name does not exist'); }
      else if (c === 't') { const text = arg.slice(k + 1); k = arg.length; if (text) pickTty(text); else picks.push(p => p.tty === sh.tty); }
      else if ('evsXLSnNmOHcCZ'.includes(c)) return absent(ctx, `${ctx.name} ${c}`);
      else return fail('unsupported option (BSD syntax)');
    }
  }

  // Which processes.
  const me = sh.cred.uid, chosen = (p: Process) => {
    if (every || (a && x)) return true;
    const own = sh.running?.uid === p.uid || p.uid === me, simple = a || x || leaders;
    if (picks.some(pick => pick(p))) return true;
    if (a && p.tty !== '?') return true;
    if (x && own) return true;
    if (leaders === 'a') return p.tty !== '?' && leader(m, p) !== p.pid;
    if (leaders === 'd') return leader(m, p) !== p.pid;
    return !simple && !picks.length && own && p.tty === sh.tty;
  };
  const known = [...m.procs.values(), ...await beside(ctx)].sort((p, q) => p.pid - q.pid);
  let found = known.filter(p => chosen(p) !== negate && (!running || /^[RD]/.test(p.stat)));
  for (const { key, down } of [...sorts].reverse()) { const get = table[key].sort!; found = found.map((p, k) => ({ p, k, v: get(p) })).sort((i, j) => (i.v < j.v ? -1 : i.v > j.v ? 1 : 0) * (down ? -1 : 1) || i.k - j.k).map(entry => entry.p); }
  // The tree: each under its parent, a child of the first process at the margin.
  const marks = new Map<number, string>();
  if (forest) {
    const shown = new Set(found.map(p => p.pid)), order: Process[] = [];
    const walk = (p: Process, before: string, depth: number, last: boolean) => {
      marks.set(p.pid, forest === 'indent' ? '  '.repeat(depth) : depth ? `${before} \\_ ` : '');
      order.push(p);
      const below = found.filter(q => q.ppid === p.pid && q.pid !== p.pid), top = p.pid === 1;
      below.forEach((q, k) => walk(q, top || !depth ? '' : `${before}${last ? '    ' : ' |  '}`, top ? 0 : depth + 1, k === below.length - 1));
    };
    for (const p of found) if (!shown.has(p.ppid)) walk(p, '', 0, true);
    found = order;
  }
  const cells = format.length ? [...format, ...extra.flatMap(names => names.split(' ').map(name => table[name]))] : LAYOUTS[layout === 'l' && y ? 'ly' : layout].split(' ').map(name => table[name]);
  const limit = wide < 0 ? -wide : !ctx.outTty || wide > 1 ? Infinity : wide === 1 ? 132 : sh.host.columns;
  const draw = (values: string[]) => {
    const line = values.map((value, k) => {
      const { width, right, name } = cells[k], end = k === values.length - 1;
      if (right) return value.padStart(width);
      if (end) return value;
      // Names too long for their column are cut, a user's with a +.
      const cut = value.length > width ? /^(e?user|ruser|uname|_uid|r?group|egroup)$/.test(name) ? `${value.slice(0, width - 1)}+` : value.slice(0, width) : value;
      return cut.padEnd(width);
    }).join(' ');
    return `${[...line].slice(0, limit).join('')}\n`;
  };
  if (headers && cells.some(cell => cell.head !== '')) ctx.out(draw(cells.map(cell => cell.head)));
  ctx.out(found.map(p => draw(cells.map(cell => `${/^(args|command|cmd|comm|ucmd|ucomm)$/.test(cell.name) ? marks.get(p.pid) ?? '' : ''}${cell.get(p)}`))).join(''));
  void bsd;
  return found.length || !picks.length ? 0 : 1;
}
// busybox's, in the images made on Alpine: columns of its own, always every process, and few options.
const BUSY: Record<string, [head: string, width: number, get: (m: Machine, p: Process) => string]> = {
  user: ['USER', 8, (m, p) => m.userName(p.uid).slice(0, 8)], group: ['GROUP', 8, (m, p) => m.groupName(m.user(p.uid)?.gid ?? 0).slice(0, 8)], comm: ['COMMAND', 16, (_, p) => p.comm], args: ['COMMAND', 256, (_, p) => p.args],
  pid: ['PID', 5, (_, p) => String(p.pid).padStart(5)], ppid: ['PPID', 5, (_, p) => String(p.ppid).padStart(5)], pgid: ['PGID', 5, (_, p) => String(p.pgid).padStart(5)], time: ['TIME', 5, (m, p) => shortTime(cpuSeconds(m, p)).padStart(5)], stat: ['STAT', 4, (_, p) => p.stat.slice(0, 1)],
};
async function busy(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, picked: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (!/^-./.test(args[i])) continue;
    for (let k = 1; k < args[i].length; k++) {
      const c = args[i][k];
      if (c === 'o') { const list = args[i].slice(k + 1) || args[++i]; if (list === undefined) { ctx.err('ps: option requires an argument: o\n'); return 1; } picked.push(...list.split(',')); break; }
      if (!'aAdeflT'.includes(c)) { ctx.err(`ps: unrecognized option: ${c}\nUsage: ps [-o COL1,COL2=HEADER] [-T]\n\nShow list of processes\n\n\t-o COL1,COL2=HEADER\tSelect columns for display\n\t-T\t\t\tShow threads\n`); return 1; }
    }
  }
  const columns: [string, number, (m: Machine, p: Process) => string][] = [];
  for (const one of picked.length ? picked : ['pid', 'user', 'time', 'args']) {
    const [name, head] = one.split('='), found = BUSY[name];
    if (/^(etime|nice|rgroup|ruser|tty|vsz|sid|rss)$/.test(name)) { ctx.err(`ps: -o ${name}: 練習用の環境では使えません（使えるのは ${Object.keys(BUSY).join('、')}）\n`); return 2; }
    if (!found) { ctx.err(`ps: bad -o argument '${name}', supported arguments: user,group,comm,args,pid,ppid,pgid,etime,nice,rgroup,ruser,time,tty,vsz,sid,stat,rss\n`); return 1; }
    columns.push([head ?? found[0], found[1], found[2]]);
  }
  const row = (cells: string[]) => `${cells.map((cell, i) => i === cells.length - 1 ? cell : cell.padEnd(columns[i][1])).join(' ').slice(0, ctx.outTty ? ctx.sh.host.columns : undefined)}\n`;
  ctx.out(row(columns.map(([head]) => head)) + [...m.procs.values(), ...await beside(ctx)].sort((p, q) => p.pid - q.pid).map(p => row(columns.map(([, , get]) => get(m, p)))).join(''));
  return 0;
}
programs({ ps: (ctx, args) => ctx.m.parts.has('container') && ctx.m.fs.has('/etc/alpine-release') ? busy(ctx, args) : ps(ctx, args) });
