// at, atq, atrm, batch: jobs done once. Each waits as a file in the spool, a script that sets things up as they were and then runs the
// commands, with the queue, number and time in its name; atd runs it when its time comes.
import type { Machine } from '../machine.ts';
import { programs, type Ctx } from '../shell.ts';
import { findUnit } from '../state.ts';
import { FsError, ROOT, type Inode } from '../vfs.ts';
import { sbin } from '../world.ts';
import { formatDate, fromLocal, localParts, type LocalParts } from '../zone.ts';
import { getopt } from './getopt.ts';
import { asCaller, mail, pam, runWork } from './schedule-lib.ts';
import { CLOCKS } from './systemd.ts';

export const atDir = (m: Machine) => m.distro === 'ubuntu' ? '/var/spool/cron/atjobs' : '/var/spool/at';
interface Job { id: number; queue: string; at: number; path: string; node: Inode }
function jobs(m: Machine): Job[] {
  const dir = m.fs.has(atDir(m));
  if (dir?.type !== 'd') return [];
  return m.fs.list(dir).flatMap(name => {
    const f = /^([a-zA-Z])([0-9a-f]{5})([0-9a-f]{8})$/.exec(name), path = `${atDir(m)}/${name}`, node = f && m.fs.has(path);
    return f && node ? [{ id: parseInt(f[2], 16), queue: f[1], at: parseInt(f[3], 16) * 60_000, path, node }] : [];
  }).sort((a, b) => a.id - b.id);
}
const unit = (m: Machine) => findUnit(m, 'atd');

CLOCKS.push({
  next: m => { const list = unit(m)?.active === 'active' ? jobs(m) : []; return list.length ? Math.max(Math.min(...list.map(job => job.at)), m.now()) : null; },
  fire(m) { for (const job of jobs(m)) if (job.at <= m.now()) void run(m, job); },
});
async function run(m: Machine, job: Job) {
  const text = m.fs.text(job.node), user = m.user(job.node.uid), [, to = '', always = '0'] = /^# mail (\S+) (-?\d)/m.exec(text) ?? [];
  m.fs.unlink(job.path, ROOT);
  if (!user) return;
  const pid = m.nextPid++;
  pam(m, 'atd', pid, 'atd', `opened for user ${user.name}(uid=${user.uid}) by ${user.name}(uid=1)`, 'atd.service');
  // The script goes in as the shell's input; -c keeps the errors' words the same here.
  const { output } = await runWork(m, { user, command: ['sh', '-c', text], env: { HOME: user.home, LOGNAME: user.name, USER: user.name, SHELL: '/bin/sh', PATH: '/usr/bin:/bin' }, parent: unit(m)?.pid ?? 1 });
  if ((output && always !== '-1') || always === '1') mail(m, to || user.name, [`Subject: Output from your job ${String(job.id).padStart(8)}`, `To: ${to || user.name}`], output);
  pam(m, 'atd', pid, 'atd', `closed for user ${user.name}`, 'atd.service');
}

// The time, in at's own language: 17:00, now + 5 minutes, noon tomorrow, 9am Dec 24.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const FULL_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], FULL_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const monthOf = (word = '') => { const at = Math.max(MONTHS.indexOf(word), FULL_MONTHS.indexOf(word)); return at + 1; }, dayOf = (word = '') => Math.max(DAYS.indexOf(word), FULL_DAYS.indexOf(word));
const PERIODS: Record<string, 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year'> = { min: 'minute', minute: 'minute', minutes: 'minute', hour: 'hour', hours: 'hour', day: 'day', days: 'day', week: 'week', weeks: 'week', month: 'month', months: 'month', year: 'year', years: 'year' };
class Garbled extends Error {}
function parseTime(m: Machine, sh: Ctx['sh'], text: string): number {
  const p: LocalParts = localParts(m, sh, m.now());
  const tokens = text.toLowerCase().match(/\d{4}-\d\d-\d\d|\d{1,2}\.\d{1,2}\.\d{2,4}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d+|[a-z]+|\S/g) ?? [];
  let i = 0;
  const peek = (n = 0) => tokens[i + n] ?? '';
  const known = (word: string) => /^\d|^[-+:,.]$/.test(word) || word in PERIODS || monthOf(word) > 0 || dayOf(word) >= 0 || ['now', 'noon', 'midnight', 'teatime', 'today', 'tomorrow', 'next', 'am', 'pm', 'utc'].includes(word);
  // The scanner takes a word it does not know a letter at a time.
  const syntax = () => { const last = peek(); return new Garbled(last ? `syntax error. Last token seen: ${known(last) ? last : last[0]}\n` : ''); };
  let hour = p.hour, minute = p.minute, timed = false, date: [number, number, number] | null = null, nowed = false, plusDays = 0;
  const year = (word: string) => word.length > 2 ? Number(word) : Number(word) + (Number(word) < 70 ? 2000 : 1900);
  const add = { minute: 0, hour: 0, day: 0, week: 0, month: 0, year: 0 };
  if (!tokens.length) throw new Garbled('');
  const time = (): boolean => {
    const word = peek();
    if (word === 'noon' || word === 'midnight' || word === 'teatime') { hour = { noon: 12, midnight: 0, teatime: 16 }[word]; minute = 0; i++; timed = true; return true; }
    if (!/^\d{1,4}$/.test(word)) return false;
    const after = peek(1), half = (h: number) => { const which = peek(); if (which !== 'am' && which !== 'pm') return h; if (h < 1 || h > 12) throw new Garbled(`Problem in hours specification. Last token seen: ${which}\n`); i++; return h % 12 + (which === 'pm' ? 12 : 0); };
    if (after === ':') {
      if (!/^\d\d$/.test(peek(2))) { i += 2; throw syntax(); }
      hour = Number(word); minute = Number(peek(2)); const said = `${word}:${peek(2)}`;
      i += 3;
      if (hour > 23) throw new Garbled(`Problem in hours specification. Last token seen: ${said}\n`);
      if (minute > 59) throw new Garbled(`Problem in minutes specification. Last token seen: ${said}\n`);
      hour = half(hour);
    } else if (word.length <= 2 && (after === 'am' || after === 'pm')) { i++; hour = half(Number(word)); minute = 0; } else if (word.length === 4) {
      hour = Number(word.slice(0, 2)); minute = Number(word.slice(2));
      if (hour > 23 || minute > 59) throw new Garbled(`Problem in ${hour > 23 ? 'hours' : 'minutes'} specification. Last token seen: ${word}\n`);
      i++;
    } else return false;
    timed = true;
    return true;
  };
  const day = (): boolean => {
    const word = peek(); let f: RegExpExecArray | null;
    const take = (y: number, mo: number, d: number, n: number) => { if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) throw new Garbled(`Error in day of month. Last token seen: ${word}\n`); date = [y, mo, d]; i += n; return true; };
    // Without a year, the next such day.
    const soon = (mo: number, d: number) => mo < p.month || (mo === p.month && d < p.day) ? p.year + 1 : p.year;
    if ((f = /^(\d{4})-(\d\d)-(\d\d)$/.exec(word))) return take(Number(f[1]), Number(f[2]), Number(f[3]), 1);
    if ((f = /^(\d+)\.(\d+)\.(\d+)$/.exec(word))) return take(year(f[3]), Number(f[2]), Number(f[1]), 1);
    if ((f = /^(\d+)[/-](\d+)[/-](\d+)$/.exec(word))) return word.includes('/') ? take(year(f[3]), Number(f[1]), Number(f[2]), 1) : take(year(f[3]), Number(f[2]), Number(f[1]), 1);
    if (/^\d{6}$/.test(word)) return take(year(word.slice(4)), Number(word.slice(0, 2)), Number(word.slice(2, 4)), 1);
    if (/^\d{8}$/.test(word)) return take(Number(word.slice(4)), Number(word.slice(0, 2)), Number(word.slice(2, 4)), 1);
    if (monthOf(word) && /^\d{1,2}$/.test(peek(1))) { const d = Number(peek(1)), comma = peek(2) === ',' ? 1 : 0, given = /^\d{4}$/.test(peek(2 + comma)); return take(given ? Number(peek(2 + comma)) : soon(monthOf(word), d), monthOf(word), d, 2 + (given ? comma + 1 : 0)); }
    if (/^\d{1,2}$/.test(word) && monthOf(peek(1))) { const given = /^\d{4}$/.test(peek(2)); return take(given ? Number(peek(2)) : soon(monthOf(peek(1)), Number(word)), monthOf(peek(1)), Number(word), given ? 3 : 2); }
    if (word === 'today' || word === 'tomorrow') { plusDays = word === 'tomorrow' ? 1 : 0; date = [p.year, p.month, p.day]; i++; return true; }
    if (word === 'next' && PERIODS[peek(1)]) { add[PERIODS[peek(1)]] += 1; date = [p.year, p.month, p.day]; i += 2; return true; }
    const named = dayOf(word === 'next' ? peek(1) : word);
    if (named >= 0) { const ahead = (named - p.weekday + 7) % 7, past = hour * 60 + minute <= p.hour * 60 + p.minute; plusDays = ahead || (word === 'next' || past ? 7 : 0); date = [p.year, p.month, p.day]; i += word === 'next' ? 2 : 1; return true; }
    return false;
  };
  if (peek() === 'now') { nowed = true; i++; } else if (time()) { if (peek() === 'utc') i++; if (peek() && peek() !== '+' && peek() !== '-' && !day()) throw syntax(); } else if (!day()) throw syntax();
  while (peek() === '+' || peek() === '-') {
    const sign = peek() === '+' ? 1 : -1, period = PERIODS[peek(2)];
    if (!/^\d+$/.test(peek(1))) { i++; throw syntax(); }
    if (!period) { i += 2; throw syntax(); }
    add[period] += sign * Number(peek(1)); i += 3;
  }
  if (peek()) throw syntax();
  if (timed && !date && !nowed && hour * 60 + minute <= p.hour * 60 + p.minute) plusDays = 1;
  const [y, mo, d] = date ?? [p.year, p.month, p.day];
  return fromLocal(m, sh, y + add.year, mo + add.month, d + plusDays + add.day + add.week * 7, hour + add.hour, minute + add.minute);
}

const USAGE = 'Usage: at [-V] [-q x] [-f file] [-u username] [-mMlbv] timespec ...\n       at [-V] [-q x] [-f file] [-u username] [-mMlbv] -t time\n       at -c job ...\n       at [-V] -l [-o timeformat] [job ...]\n       atq [-V] [-q x] [-o timeformat] [job ...]\n       at [ -rd ] job ...\n       atrm [-V] job ...\n       batch\n';
function allowed(m: Machine, name: string): boolean {
  if (name === 'root') return true;
  const has = (path: string) => m.text(path).split('\n').some(line => line.trim() === name);
  return m.fs.has('/etc/at.allow') ? has('/etc/at.allow') : m.fs.has('/etc/at.deny') ? !has('/etc/at.deny') : false;
}
const when = (ctx: Ctx, at: number) => formatDate(ctx.m, ctx.sh, at, '%a %b %e %H:%M:%S %Y');
const escape = (text: string) => text.replace(/[^\w@%+=:,./^\n-]/g, '\\$&').replace(/\n/g, '"\n"');
async function submit(ctx: Ctx, at: number, queue: string, { file, post = 0 }: { file?: string; post?: number }): Promise<number> {
  const { m, sh } = ctx, user = m.user(sh.cred.uid)!;
  ctx.err('warning: commands will be executed using /bin/sh\n');
  let text = '';
  if (file !== undefined) { try { text = m.fs.read(file, sh.cred, sh.cwd); } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`Cannot open input file ${file}: ${error.message}\n`); return 1; } } else if (ctx.in.tty) {
    ctx.err(`at ${when(ctx, at)}\n`);
    for (;;) { const line = await sh.host.ask('at> '); if (line === null) break; text += `${line}\n`; }
    ctx.err('<EOT>\n');
  } else text = await ctx.in.all();
  const env = sh.environment().filter(([name]) => !['TERM', 'DISPLAY', '_', 'SHELLOPTS', 'BASH_VERSINFO', 'EUID', 'GROUPS', 'PPID', 'UID', 'SHELL'].includes(name)).map(([name, value]) => `${name}=${escape(value)}; export ${name}\n`).join('');
  const script = `#!/bin/sh\n# atrun uid=${user.uid} gid=${user.gid}\n# mail ${user.name} ${post}\numask ${sh.umask.toString(8)}\n${env}cd ${escape(sh.cwd)} || {\n\t echo 'Execution directory inaccessible' >&2\n\t exit 1\n}\n${text}\n`;
  const count = `${atDir(m)}/.SEQ`, id = (parseInt(m.text(count).trim() || '0', 16) + 1) % 0xfffff, owner = m.group('daemon')?.gid ?? 1, daemon = m.user('daemon')?.uid ?? 1;
  m.put(count, `${id.toString(16).padStart(5, '0')}\n`, { mode: 0o600, uid: daemon, gid: owner });
  m.put(`${atDir(m)}/${queue}${id.toString(16).padStart(5, '0')}${Math.floor(at / 60_000).toString(16).padStart(8, '0')}`, script, { mode: 0o700, uid: user.uid, gid: owner });
  ctx.err(`job ${id} at ${when(ctx, at)}\n`);
  if (unit(m)?.active !== 'active') ctx.err("Can't open /run/atd.pid to signal atd. No atd running?\n");
  return 0;
}
async function at(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, as = ctx.name, me = m.user(sh.cred.uid)?.name ?? '', root = sh.cred.uid === 0;
  if (as === 'batch' && args.length) { ctx.err('batch accepts no parameters\n'); return 1; }
  // The times may hold a minus of their own: options end at the first word.
  const o = getopt(args, as === 'atrm' ? 'V' : as === 'atq' ? 'hq:Vo:' : 'hVq:f:Mmu:bvlrdt:co:', {}, { first: true });
  if (o.error) { ctx.err(`${as}: ${o.error}\n${USAGE}`); return 1; }
  const has = (key: string) => o.list.some(([k]) => k === key), get = (key: string) => o.list.findLast(([k]) => k === key)?.[1];
  if (has('V')) ctx.err(`at version ${m.distro === 'ubuntu' ? '3.2.5' : '3.1.23'}\n${m.distro === 'ubuntu' ? 'Please report bugs to the Debian bug tracking system (http://bugs.debian.org/)\nor contact the maintainers (at@packages.debian.org).\n' : ''}`);
  if (has('h')) { ctx.err(USAGE); return 1; }
  if (has('V') && !o.rest.length) return 0;
  for (const key of ['u', 'o']) if (has(key)) { ctx.err(`${as}: -${key}: このオプションは練習用の環境では使えません\n`); return 2; }
  if (!allowed(m, me)) { ctx.err(`You do not have permission to use ${as === 'batch' ? 'at' : as}.\n`); return 1; }
  const mine = jobs(m).filter(job => root || job.node.uid === sh.cred.uid);
  if (as === 'atq' || has('l')) {
    const ids = o.rest.map(Number);
    for (const job of mine) if ((!ids.length || ids.includes(job.id)) && (!has('q') || get('q') === job.queue)) ctx.out(`${job.id}\t${when(ctx, job.at)} ${job.queue} ${m.userName(job.node.uid)}\n`);
    return 0;
  }
  if (as === 'atrm' || has('r') || has('d') || has('c')) {
    if (!o.rest.length) { ctx.err(USAGE); return 1; }
    let status = 0;
    for (const word of o.rest) {
      if (!/^\d+$/.test(word)) { ctx.err(`at: unknown jobid: ${word}\n`); return 1; }
      const job = jobs(m).find(one => one.id === Number(word));
      if (!job) { ctx.err(`Cannot find jobid ${word}\n`); status = 1; continue; }
      if (!mine.some(one => one.id === job.id)) { ctx.err(`${word}: Not owner\n`); return 1; }
      if (has('c')) ctx.out(m.fs.text(job.node)); else m.fs.unlink(job.path, ROOT);
    }
    return status;
  }
  const queue = get('q') ?? (as === 'batch' || has('b') ? 'b' : 'a');
  if (!/^[a-zA-Z]$/.test(queue)) { ctx.err(USAGE); return 1; }
  const post = has('M') ? -1 : has('m') ? 1 : 0, floor = Math.floor(m.now() / 60_000) * 60_000;
  // batch waits for the computer to be idle, which this one is.
  if (as === 'batch' || has('b')) return submit(ctx, floor, queue, { file: get('f'), post });
  let time: number;
  if (has('t')) {
    const f = /^(?:(\d\d)?(\d\d))?(\d\d)(\d\d)(\d\d)(\d\d)(?:\.\d\d)?$/.exec(get('t')!), now = localParts(m, sh, m.now());
    if (!f) { ctx.err(`invalid date format: ${get('t')}\n`); return 1; }
    time = fromLocal(m, sh, f[2] ? Number(f[1] ?? '20') * 100 + Number(f[2]) : now.year, Number(f[3]), Number(f[4]), Number(f[5]), Number(f[6]));
  } else {
    try { time = parseTime(m, sh, o.rest.join(' ')); } catch (error) { if (!(error instanceof Garbled)) throw error; ctx.err(`${error.message}Garbled time\n`); return 1; }
  }
  if (time < floor) { ctx.err('at: refusing to create job destined in the past\n'); return 1; }
  if (has('v')) ctx.err(`${when(ctx, time)}\n\n`);
  return submit(ctx, time, queue, { file: get('f'), post });
}
const own = (ctx: Ctx, args: string[]) => asCaller(ctx, () => at(ctx, args));
programs({ at: own, atq: own, atrm: own, batch: own, atd(ctx) { ctx.err('atd: 練習用の環境では、systemctl start atd で動かしてください\n'); return 1; } });
sbin('atd');
