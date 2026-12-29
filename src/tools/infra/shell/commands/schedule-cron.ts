// cron: reads the crontabs, works out when each line runs next, and runs it when the practice clock gets there (by CLOCKS of
// ./systemd.ts, from plain data and the files alone, so that a copied World goes on by itself).
import type { Machine, User } from '../machine.ts';
import { findUnit, log, ON_BOOT, UNIT_STARTED } from '../state.ts';
import { fromLocal, localParts, zoneName } from '../zone.ts';
import { mail, pam, runWork } from './schedule-lib.ts';
import { CLOCKS } from './systemd.ts';

export interface Entry { minute: Set<number>; hour: Set<number>; day: Set<number>; month: Set<number>; weekday: Set<number>; anyDay: boolean; anyWeekday: boolean; reboot?: boolean; user?: string; command: string; env: [string, string][] }
// `line`: the count of lines before the wrong one, as crontab says it (one more when the line ended too early).
export interface Table { entries: Entry[]; error?: { line: number; what: string }; warnings: string[] }
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const FIELDS = [['minute', 'minute', 0, 59], ['hour', 'hour', 0, 23], ['day', 'day-of-month', 1, 31], ['month', 'month', 1, 12], ['weekday', 'day-of-week', 0, 7]] as const;
const NICKNAMES: Record<string, string> = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };

// One field: *, 5, 1-5, */10, 1,15, mon-fri. Null when it is wrong.
function field(text: string, low: number, high: number, names: string[] | null, base: number, warnings: string[]): Set<number> | null {
  const out = new Set<number>();
  const number = (word: string) => { if (/^\d+$/.test(word)) return Number(word); const at = names?.indexOf(word.toLowerCase()) ?? -1; return at < 0 ? NaN : at + base; };
  for (const part of text.split(',')) {
    const f = /^(\*|[A-Za-z0-9]+)(?:-([A-Za-z0-9]+))?(?:\/(\d+))?$/.exec(part);
    if (!f || (f[1] === '*' && f[2])) return null;
    const from = f[1] === '*' ? low : number(f[1]), to = f[1] === '*' ? high : f[2] ? number(f[2]) : f[3] ? NaN : from, step = f[3] === undefined ? 1 : Number(f[3]);
    if (!(from >= low && from <= high && to >= low && to <= high) || step < 1) return null;
    if (step > high && step > 1) warnings.push(`Warning: Step size ${step} higher than possible maximum of ${high}`);
    for (let n = from; n <= to; n += step) out.add(n);
  }
  return out;
}
const cache = new Map<string, Table>();
// `system`: a table with the user's name before the command (/etc/crontab, /etc/cron.d).
export function parseTable(text: string, system = false): Table {
  const key = `${system}${text}`, known = cache.get(key);
  if (known) return known;
  const entries: Entry[] = [], env: [string, string][] = [], warnings: string[] = [];
  let table: Table = { entries, warnings };
  for (const [i, whole] of text.split('\n').entries()) {
    const line = whole.replace(/^[ \t]+/, '');
    if (!line || line.startsWith('#')) continue;
    const setting = /^(?:([A-Za-z_]\w*)|"([^"]+)"|'([^']+)')[ \t]*=[ \t]*(.*)$/.exec(line);
    if (setting) { env.push([setting[1] ?? setting[2] ?? setting[3], setting[4].trim().replace(/^(["'])(.*)\1$/, '$2')]); continue; }
    const wrong = (what: string, ended = false) => { table = { entries, warnings, error: { line: i + (ended ? 1 : 0), what } }; };
    let times = line, rest = '', reboot = false;
    if (line.startsWith('@')) {
      const [, name, after] = /^(\S+)[ \t]*(.*)$/.exec(line)!;
      reboot = name === '@reboot';
      if (!reboot && !NICKNAMES[name]) { wrong('bad time specifier'); break; }
      times = reboot ? '* * * * *' : NICKNAMES[name]; rest = after;
    }
    const sets: Record<string, Set<number>> = {}, words: string[] = [];
    let left = times, bad = '', ended = false;
    for (const [name, what, low, high] of FIELDS) {
      const f = /^(\S+)([ \t]*)/.exec(left);
      if (!f) { bad = `bad ${what}`; ended = true; break; }
      left = left.slice(f[0].length);
      const names = name === 'month' ? MONTHS : name === 'weekday' ? DAYS : null, set = field(f[1], low, high, names, name === 'month' ? 1 : 0, warnings);
      if (!set) { bad = `bad ${what}`; ended = !f[2] && !left; break; }
      words.push(f[1]); sets[name] = set;
    }
    if (bad) { wrong(bad, ended); break; }
    if (sets.weekday.has(7)) sets.weekday.add(0);
    let command = line.startsWith('@') ? rest : left, user: string | undefined;
    if (system) { const f = /^(\S+)[ \t]*(.*)$/.exec(command); if (!f) { wrong('bad username'); break; } user = f[1]; command = f[2]; }
    entries.push({ minute: sets.minute, hour: sets.hour, day: sets.day, month: sets.month, weekday: sets.weekday, anyDay: words[2].startsWith('*'), anyWeekday: words[4].startsWith('*'), ...(reboot && { reboot }), ...(user && { user }), command, env: [...env] });
  }
  if (cache.size > 300) cache.clear();
  cache.set(key, table);
  return table;
}
// The day of the month and the day of the week: both must fit when either is *, else one is enough.
const dayFits = (e: Entry, day: number, weekday: number) => e.anyDay || e.anyWeekday ? e.day.has(day) && e.weekday.has(weekday) : e.day.has(day) || e.weekday.has(weekday);
export function matches(m: Machine, e: Entry, at: number): boolean { const p = localParts(m, null, at); return !e.reboot && e.minute.has(p.minute) && e.hour.has(p.hour) && e.month.has(p.month) && dayFits(e, p.day, p.weekday); }
// The first minute after a moment at which a line runs, within some years.
export function nextRun(m: Machine, e: Entry, after: number): number | null {
  if (e.reboot || !e.minute.size || !e.hour.size) return null;
  const p = localParts(m, null, after), start = Date.UTC(p.year, p.month - 1, p.day);
  const minutes = [...e.minute].sort((a, b) => a - b), hours = [...e.hour].sort((a, b) => a - b);
  for (let d = 0; d < 366 * 9; d++) {
    const day = new Date(start + d * 86400_000);
    if (!e.month.has(day.getUTCMonth() + 1) || !dayFits(e, day.getUTCDate(), day.getUTCDay())) continue;
    for (const hour of hours) if (d || hour >= p.hour) for (const minute of minutes) if (d || hour > p.hour || minute >= p.minute) {
      const at = fromLocal(m, null, day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), hour, minute);
      if (at > after) return at;
    }
  }
  return null;
}

// The tables on a computer.
export const spoolDir = (m: Machine) => m.distro === 'ubuntu' ? '/var/spool/cron/crontabs' : '/var/spool/cron';
export const cronUnit = (m: Machine) => findUnit(m, m.distro === 'ubuntu' ? 'cron' : 'crond');
interface Tab { path: string; system: boolean; label: string; owner: string; text: string; stamp: string; refused?: string }
function tabs(m: Machine): Tab[] {
  const out: Tab[] = [], ubuntu = m.distro === 'ubuntu';
  const add = (path: string, system: boolean, label: string, owner: string) => {
    const node = m.fs.has(path);
    if (node?.type !== 'f') return;
    const refused = system && node.uid !== 0 ? `(${label}) WRONG FILE OWNER (${path})` : system && node.mode & 0o022 ? `(${label}) ${ubuntu ? `INSECURE MODE (group/other writable) (${path})` : `BAD FILE MODE (${path})`}` : undefined;
    out.push({ path, system, label, owner, text: m.fs.text(node), stamp: `${node.ino}:${node.mtime}:${node.mode}:${node.uid}:${node.data.length}`, refused });
  };
  add('/etc/crontab', true, '*system*', 'root');
  const dir = m.fs.has('/etc/cron.d');
  // Ubuntu passes over names with a dot in them.
  if (dir?.type === 'd') for (const name of m.fs.list(dir)) if (ubuntu ? /^[\w-]+$/.test(name) : !/^\.|~$|\.(rpm(save|orig|new)|swp)$/.test(name)) add(`/etc/cron.d/${name}`, true, `*system*${ubuntu ? name : ''}`, 'root');
  const spool = m.fs.has(spoolDir(m));
  if (spool?.type === 'd') for (const name of m.fs.list(spool)) if (m.user(name)) add(`${spoolDir(m)}/${name}`, false, name, name);
  return out;
}
const whole = (tab: Tab) => tab.text === '' || tab.text.endsWith('\n');
const usable = (m: Machine, tab: Tab) => { const { entries, error } = parseTable(tab.text, tab.system); return tab.refused || error || !whole(tab) || (m.distro === 'ubuntu' && entries.some(e => e.user && !m.user(e.user))) ? [] : entries.filter(e => !tab.system || m.user(e.user!)); };

// `last`: the last minute looked at; `skew`: how the clock stood then (after it is set, what was skipped is not made up for).
// `seen`: each table as it was last read, so that a changed one is told in the log.
export interface Cron { last: number; skew: number; seen: Record<string, string> }
const MINUTE = 60_000, stamps = (list: Tab[]) => Object.fromEntries(list.map(tab => [tab.path, tab.stamp])), floor = (ms: number) => Math.floor(ms / MINUTE) * MINUTE;
export const cron = (m: Machine): Cron => {
  const c = m.part<Cron>('cron', () => ({ last: floor(m.now()), skew: m.skew, seen: stamps(tabs(m)) }));
  if (c.skew !== m.skew || c.last > m.now()) { c.skew = m.skew; c.last = floor(m.now()); }
  return c;
};
// The tables as they stand have been read, and the clock is there.
export const watchFrom = (m: Machine, now: number) => { m.parts.set('cron', { last: floor(now), skew: m.skew, seen: stamps(tabs(m)) } satisfies Cron); };
const memo = new WeakMap<Machine, { key: string; from: number; at: number | null }>();
function due(m: Machine): number | null {
  const unit = cronUnit(m);
  if (unit?.active !== 'active') return null;
  const c = cron(m), list = tabs(m), from = Math.max(c.last, floor(unit.since ?? 0));
  if (list.some(tab => c.seen[tab.path] !== tab.stamp) || Object.keys(c.seen).length !== list.length) return from + MINUTE + 1000;
  const key = `${zoneName(m, null)}|${m.users().length}|${list.map(tab => `${tab.path}:${tab.stamp}`).join('|')}`, old = memo.get(m);
  if (old?.key === key && old.from <= from && (old.at === null || old.at > from)) return old.at === null ? null : old.at + 1000;
  let at: number | null = null;
  for (const tab of list) for (const e of usable(m, tab)) { const next = nextRun(m, e, from); if (next !== null && (at === null || next < at)) at = next; }
  memo.set(m, { key, from, at });
  // cron wakes a second after the minute.
  return at === null ? null : at + 1000;
}

async function run(m: Machine, user: User, e: Entry) {
  const ubuntu = m.distro === 'ubuntu', daemon = cronUnit(m)?.pid ?? 1, ident = ubuntu ? 'CRON' : 'CROND', unit = cronUnit(m)?.name;
  // A % ends the command: what follows is its input, with a new line at each further one.
  const at = /(?<!\\)%/.exec(e.command), shown = (at ? e.command.slice(0, at.index) : e.command).replace(/\\%/g, '%'), input = at ? `${e.command.slice(at.index + 1).replace(/(?<!\\)%/g, '\n').replace(/\\%/g, '%')}\n` : '';
  const env: Record<string, string> = { ...Object.fromEntries(e.env), SHELL: e.env.findLast(([name]) => name === 'SHELL')?.[1] ?? '/bin/sh', ...(!ubuntu && { USER: user.name }), HOME: user.home, LOGNAME: user.name, PATH: ubuntu ? '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games:/usr/local/games:/snap/bin' : '/usr/bin:/bin', LANG: 'C.UTF-8', ...Object.fromEntries(e.env.filter(([name]) => name !== 'LOGNAME' && name !== 'USER')) };
  const child = m.spawn({ args: ubuntu ? '/usr/sbin/CRON -f -P' : '/usr/sbin/CROND -n', comm: ubuntu ? 'cron' : 'crond', ppid: daemon, uid: 0, stat: 'S' });
  if (ubuntu) pam(m, ident, child.pid, 'cron', `opened for user ${user.name}(uid=${user.uid}) by ${user.name}(uid=0)`, unit);
  log(m, ident, `(${user.name}) CMD (${shown})`, { pid: m.nextPid, facility: 'cron', unit });
  const { output, pid } = await runWork(m, { user, command: [env.SHELL, '-c', shown], env, input, cwd: env.HOME, parent: child.pid });
  if (!ubuntu) {
    // With no mail program, AlmaLinux's cron writes the output to the log.
    for (const line of output.split('\n').filter(Boolean)) log(m, ident, `(${user.name}) CMDOUT (${line})`, { pid, facility: 'cron', unit });
    log(m, ident, `(${user.name}) CMDEND (${shown})`, { pid, facility: 'cron', unit });
  } else if (output && env.MAILTO !== '') {
    const to = env.MAILTO ?? user.name;
    if (!to.split(',').map(name => mail(m, name.trim(), ['From: root (Cron Daemon)', `To: ${to}`, `Subject: Cron <${user.name}@${m.hostname}> ${shown}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit', ...Object.entries(env).filter(([name]) => name !== 'PATH' && name !== 'LANG' || e.env.some(([other]) => other === name)).map(([name, value]) => `X-Cron-Env: <${name}=${value}>`)], output)).some(Boolean)) log(m, ident, `(${user.name}) MAIL (mailed ${output.length} bytes of output but got status 0x0043 from MTA)`, { pid: child.pid, facility: 'cron', unit });
  }
  if (ubuntu) pam(m, ident, child.pid, 'cron', `closed for user ${user.name}`, unit);
  m.procs.delete(child.pid);
}
// What cron says of a table it reads anew.
function reread(m: Machine, starting = false) {
  const c = cron(m), unit = cronUnit(m), ubuntu = m.distro === 'ubuntu', ident = ubuntu ? 'cron' : 'crond', say = (message: string) => log(m, ident, message, { pid: unit?.pid, unit: unit?.name, facility: 'cron' });
  const list = tabs(m);
  for (const tab of list) {
    if (c.seen[tab.path] === tab.stamp) continue;
    if (tab.refused) { say(tab.refused); continue; }
    if (!starting && (c.seen[tab.path] !== undefined || !tab.system)) say(`(${tab.label}) RELOAD (${ubuntu ? tab.system ? tab.path : `crontabs/${tab.label}` : tab.path})`);
    const { error, entries } = parseTable(tab.text, tab.system), stranger = !error && entries.find(e => e.user && !m.user(e.user));
    if (!whole(tab)) say(`(${tab.label}) ERROR (Missing newline before EOF, this crontab file will be ignored)`);
    else if (error || stranger) { say(`Error: ${error?.what ?? 'bad username'}; while reading ${tab.system ? tab.path : `crontab for user ${tab.label}`}`); say(`(${tab.label}) ERROR (Syntax error, this crontab file will be ignored)`); }
  }
  c.seen = stamps(list);
}
function start(m: Machine, choose: (e: Entry) => boolean) {
  for (const tab of tabs(m)) for (const e of usable(m, tab)) if (choose(e)) { const user = m.user(e.user ?? tab.owner); if (user) void run(m, user, e); }
}
// Started again, it reads them all and complains again of what is wrong.
for (const name of ['cron.service', 'crond.service']) { const before = UNIT_STARTED[name]; UNIT_STARTED[name] = (m, unit) => { before?.(m, unit); if (!m.parts.has('cron')) return; cron(m).seen = {}; reread(m, true); }; }
CLOCKS.push({
  next: due,
  fire(m) {
    const c = cron(m), minute = floor(m.now());
    reread(m);
    c.last = minute;
    start(m, e => matches(m, e, minute));
  },
});
ON_BOOT.push(m => { if (cronUnit(m)?.active !== 'active') return; const c = cron(m); c.last = floor(m.now()); start(m, e => e.reboot === true); });
